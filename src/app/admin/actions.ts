"use server";

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { verifyAdminStatus } from "@/lib/auth/admin";
import { revalidatePath } from "next/cache";
import { encryptCredentials } from "@/lib/crypto/credentials";
import { syncClinicToAgencyCrm } from "@/lib/crm-bridge";
import { getPlan } from "@/lib/plans";
import type { ClinicStatus, PlanTier, CrmProvider, Database } from "@/types/database";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");

  const isAdmin = await verifyAdminStatus(user);
  if (!isAdmin) throw new Error("Not authorized: Admin privilege required.");

  return createAdminClient();
}

export async function createManualClient(data: {
  name: string;
  contact_email: string;
  phone_number: string;
  receptionist_name: string;
  plan_tier: PlanTier;
  crm_provider: CrmProvider;
}) {
  const supabase = await requireAdmin();
  const plan = getPlan(data.plan_tier);

  const { data: clinic, error } = await supabase
    .from("clinics")
    .insert({
      ...data,
      name: data.name.trim(),
      contact_email: data.contact_email.trim().toLowerCase(),
      phone_number: data.phone_number.trim(),
      receptionist_name: data.receptionist_name.trim(),
      plan_price_cents: plan.priceCents,
      setup_fee_paid: true,
      status: "onboarding",
      subscription_status: "active",
    })
    .select("*")
    .single();

  if (error) {
    if (error.code === "23505") {
      return { error: "A clinic with this contact email already exists." };
    }
    return { error: error.message };
  }

  await syncClinicToAgencyCrm({
    clinic,
    stage: "Onboarding",
    nextAction: "Send setup link & begin 14-business-day EMR integration",
  });

  revalidatePath("/admin");

  const setupUrl = `/signup/finish?clinicId=${clinic.id}`;
  return { success: true, clinicId: clinic.id, setupUrl };
}

export async function disconnectAgent(clinicId: string) {
  const supabase = await requireAdmin();
  const { error } = await supabase
    .from("clinics")
    .update({
      agent_id: null,
      agent_phone_number: null,
      agent_provisioning_status: "pending",
    })
    .eq("id", clinicId);

  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clinicId}`);
  return { success: true };
}

export async function updateAgentConnection(clinicId: string, data: { agentId: string; agentPhoneNumber: string }) {
  const supabase = await requireAdmin();
  const { error } = await supabase
    .from("clinics")
    .update({ agent_id: data.agentId.trim() || null, agent_phone_number: data.agentPhoneNumber.trim() || null })
    .eq("id", clinicId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clinicId}`);
  return { success: true };
}

export async function updateCrmCredentials(clinicId: string, credentials: { apiKey: string; accountIdentifier: string; notes: string }) {
  const supabase = await requireAdmin();
  const encrypted = encryptCredentials({
    api_key: credentials.apiKey.trim(),
    accountIdentifier: credentials.accountIdentifier.trim(),
    notes: credentials.notes.trim(),
  });
  const { error } = await supabase
    .from("integration_credentials")
    .upsert(
      {
        clinic_id: clinicId,
        provider: "crm",
        credentials: encrypted as unknown as Database["public"]["Tables"]["integration_credentials"]["Row"]["credentials"],
      },
      { onConflict: "clinic_id,provider" }
    );
  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clinicId}`);
  return { success: true };
}

export async function updateEscalationNumber(clinicId: string, escalationPhoneNumber: string) {
  const supabase = await requireAdmin();
  const { error } = await supabase
    .from("clinics")
    .update({ escalation_phone_number: escalationPhoneNumber.trim() || null })
    .eq("id", clinicId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/clients/${clinicId}`);
  return { success: true };
}

export async function retryProvisioning(clinicId: string) {
  const supabase = await requireAdmin();
  const { data: clinic, error: fetchError } = await supabase.from("clinics").select("*").eq("id", clinicId).single();
  if (fetchError || !clinic) return { error: "Clinic not found" };

  const { provisionAiReceptionistAgent } = await import("@/lib/retell/provision");
  const result = await provisionAiReceptionistAgent(clinic);
  revalidatePath(`/admin/clients/${clinicId}`);
  if (!result.success) return { error: result.error || "Provisioning failed" };
  return { success: true };
}

export async function updateClinicStatus(clinicId: string, status: ClinicStatus) {
  const supabase = await requireAdmin();
  const { data: clinic, error } = await supabase
    .from("clinics")
    .update({ status })
    .eq("id", clinicId)
    .select("*")
    .single();
  if (error) return { error: error.message };

  if (clinic) {
    await syncClinicToAgencyCrm({
      clinic,
      stage: status === "active" ? "Active Client" : "Onboarding",
      nextAction: status === "active" ? "Monitor live call quality weekly" : "Complete clinic setup",
    });
  }

  revalidatePath(`/admin/clients/${clinicId}`);
  revalidatePath("/admin");
  return { success: true };
}