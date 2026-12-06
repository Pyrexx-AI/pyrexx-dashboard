import { NextRequest, NextResponse, after } from "next/server";
import { verifyDodoWebhook } from "@/lib/dodo/verify-signature";
import { createAdminClient } from "@/lib/supabase/server";
import { provisionAiReceptionistAgent } from "@/lib/retell/provision";
import { syncClinicToAgencyCrm } from "@/lib/crm-bridge";
import type { SubscriptionStatus } from "@/types/database";

interface DodoEventData {
  subscription_id?: string;
  customer?: { customer_id?: string };
  product_id?: string;
  metadata?: { clinic_id?: string; includes_setup_fee?: string };
}

interface DodoWebhookPayload {
  type: string;
  data: DodoEventData;
}

function mapDodoStatus(eventType: string): SubscriptionStatus | null {
  if (eventType === "subscription.active" || eventType === "subscription.renewed") return "active";
  if (eventType === "subscription.on_hold" || eventType === "dunning.started") return "past_due";
  if (
    eventType === "subscription.cancelled" ||
    eventType === "subscription.expired" ||
    eventType === "subscription.failed"
  ) {
    return "canceled";
  }
  return null;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const payload = verifyDodoWebhook(rawBody, req.headers) as unknown as DodoWebhookPayload | null;

  if (!payload) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const clinicId = payload.data?.metadata?.clinic_id;
  if (!clinicId) {
    console.warn("[Dodo Webhook] Missing clinic_id metadata:", payload.type);
    return NextResponse.json({ received: true });
  }

  const status = mapDodoStatus(payload.type);
  if (!status) {
    return NextResponse.json({ received: true });
  }

  const supabase = createAdminClient();

  const { data: clinic, error } = await supabase
    .from("clinics")
    .update({
      subscription_status: status,
      ...(status === "active" ? { setup_fee_paid: true } : {}),
      dodo_customer_id: payload.data.customer?.customer_id,
      dodo_subscription_id: payload.data.subscription_id,
      dodo_product_id: payload.data.product_id,
      updated_at: new Date().toISOString(),
    })
    .eq("id", clinicId)
    .select("*")
    .single();

  if (error || !clinic) {
    console.error("[Dodo Webhook] DB update failed:", error);
    return NextResponse.json({ error: "Database update failed" }, { status: 500 });
  }

  if (status === "active") {
    // 1. Credit referring clinic if this account signed up with a referral code
    if (clinic.referred_by_clinic_id) {
      after(async () => {
        try {
          await supabase
            .from("clinic_referrals")
            .update({ status: "credited" })
            .eq("referred_clinic_id", clinic.id);
        } catch (refCredErr) {
          console.warn("[Referral Credit Warning]:", refCredErr);
        }
      });
    }

    // 2. Sync to agency CRM pipeline
    after(async () => {
      await syncClinicToAgencyCrm({
        clinic,
        stage: "Active Client",
        nextAction: "Complete 14-business-day EMR integration & QA launch",
      });
    });

    // 3. Atomically acquire provisioning lock and provision Retell agent
    const { data: lockedClinic } = await supabase
      .from("clinics")
      .update({ agent_provisioning_status: "provisioning", agent_provisioning_error: null })
      .eq("id", clinicId)
      .eq("agent_provisioning_status", "pending")
      .select("*")
      .maybeSingle();

    if (lockedClinic) {
      after(async () => {
        const result = await provisionAiReceptionistAgent(lockedClinic);
        if (!result.success) {
          console.error(`[Auto-Provisioning] Failed for clinic ${clinicId}:`, result.error);
        }
      });
    }
  }

  return NextResponse.json({ received: true });
}