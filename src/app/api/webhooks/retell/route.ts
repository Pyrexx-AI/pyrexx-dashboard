/**
 * POST /api/webhooks/retell
 * ───────────────────────────────────────────────────────────────
 * Verifies Retell's `x-retell-signature` via `Retell.verify()` and
 * resolves tenant ownership WITHOUT persisting ePHI (patient names,
 * transcripts, recordings, or appointment timestamps) into Supabase.
 * Updates `clinics.updated_at` as a zero-PHI sync signal so active
 * dashboards refresh live data straight from Retell's HIPAA-BAA API.
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyRetellSignature } from "@/lib/retell/verify-signature";
import { createAdminClient } from "@/lib/supabase/server";
import type { RetellWebhookPayload } from "@/lib/retell/types";

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-retell-signature");

  const isValid = await verifyRetellSignature(
    rawBody,
    signature,
    process.env.RETELL_WEBHOOK_API_KEY || process.env.RETELL_API_KEY
  );

  if (!isValid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let payload: RetellWebhookPayload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { event, call } = payload;
  if (!call?.call_id) {
    return NextResponse.json({ error: "Missing call.call_id" }, { status: 400 });
  }

  const metaClinicId = call.metadata?.["clinic_id"];
  const dynClinicId = call.retell_llm_dynamic_variables?.["clinic_id"];
  let clinicId =
    typeof metaClinicId === "string" && metaClinicId
      ? metaClinicId
      : typeof dynClinicId === "string" && dynClinicId
      ? dynClinicId
      : null;

  const supabase = createAdminClient();

  if (!clinicId && call.agent_id) {
    const { data: matchedClinic } = await supabase
      .from("clinics")
      .select("id")
      .eq("agent_id", call.agent_id)
      .maybeSingle();
    clinicId = matchedClinic?.id ?? null;
  }

  if (!clinicId) {
    console.warn(
      `[Retell Webhook] Unattributable call event (${event}) for agent ${call.agent_id} — missing clinic_id.`
    );
    return NextResponse.json({ received: true, warning: "unattributable_call_dropped" });
  }

  if (event === "call_ended" || event === "call_analyzed") {
    await supabase
      .from("clinics")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", clinicId);
  }

  return NextResponse.json({ received: true });
}

export async function GET() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}