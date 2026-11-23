import { createAdminClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/plans";
import type { Database } from "@/types/database";

type Clinic = Database["public"]["Tables"]["clinics"]["Row"];

/**
 * Mirrors a client clinic from `app.pyrexxai.com` (`clinics`) into the
 * agency sales/ops workspace in `crm.pyrexxai.com` (`companies`, `contacts`, `deals`).
 * Uses untyped `.from(...)` calls since CRM tables live in the same Supabase
 * database outside `app.pyrexxai.com`'s clinic-scoped generated types.
 */
export async function syncClinicToAgencyCrm(params: {
  clinic: Clinic;
  stage: "Onboarding" | "Active Client" | "Demo Scheduled" | "New Lead";
  nextAction: string;
}): Promise<void> {
  try {
    const admin = createAdminClient() as any;
    const { clinic, stage, nextAction } = params;

    const { data: agencyOrg } = await admin
      .from("organizations")
      .select("id")
      .eq("type", "agency")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (!agencyOrg?.id) return;
    const orgId = agencyOrg.id as string;

    // 1. Upsert Company in CRM
    let companyId: string | null = null;
    const { data: existingCompany } = await admin
      .from("companies")
      .select("id")
      .eq("org_id", orgId)
      .ilike("name", clinic.name)
      .maybeSingle();

    if (existingCompany?.id) {
      companyId = existingCompany.id;
      await admin
        .from("companies")
        .update({
          phone: clinic.phone_number,
          website: clinic.website || undefined,
          custom_fields: {
            app_clinic_id: clinic.id,
            crm_provider: clinic.crm_provider,
            plan_tier: clinic.plan_tier,
          },
        })
        .eq("id", companyId);
    } else {
      const { data: newCompany } = await admin
        .from("companies")
        .insert({
          org_id: orgId,
          name: clinic.name,
          phone: clinic.phone_number,
          website: clinic.website || null,
          custom_fields: {
            app_clinic_id: clinic.id,
            crm_provider: clinic.crm_provider,
            plan_tier: clinic.plan_tier,
          },
        })
        .select("id")
        .maybeSingle();
      companyId = newCompany?.id ?? null;
    }

    // 2. Upsert Primary Owner Contact in CRM
    const cleanEmail = clinic.contact_email.toLowerCase().trim();
    let contactId: string | null = null;
    const { data: existingContact } = await admin
      .from("contacts")
      .select("id")
      .eq("org_id", orgId)
      .eq("email", cleanEmail)
      .maybeSingle();

    if (existingContact?.id) {
      contactId = existingContact.id;
      await admin
        .from("contacts")
        .update({
          company_id: companyId || undefined,
          phone: clinic.phone_number,
          stage,
          type: stage === "Active Client" ? "client" : "lead",
        })
        .eq("id", contactId);
    } else {
      const { data: newContact } = await admin
        .from("contacts")
        .insert({
          org_id: orgId,
          company_id: companyId,
          first_name: clinic.name,
          last_name: "(Owner)",
          email: cleanEmail,
          phone: clinic.phone_number,
          type: stage === "Active Client" ? "client" : "lead",
          stage,
          custom_fields: {
            app_clinic_id: clinic.id,
            emr_target: clinic.crm_provider,
          },
        })
        .select("id")
        .maybeSingle();
      contactId = newContact?.id ?? null;
    }

    // 3. Upsert Deal in CRM Pipeline
    const planDef = getPlan(clinic.plan_tier);
    const dealValueDollars =
      (clinic.setup_fee_paid ? 0 : planDef.setupPriceCents / 100) +
      (clinic.plan_price_cents || planDef.priceCents) / 100;

    let dealId: string | null = clinic.crm_deal_id ?? null;

    if (dealId) {
      await admin
        .from("deals")
        .update({
          stage,
          value: dealValueDollars,
          next_action: nextAction,
          updated_at: new Date().toISOString(),
        })
        .eq("id", dealId);
    } else if (contactId) {
      const { data: existingDeal } = await admin
        .from("deals")
        .select("id")
        .eq("org_id", orgId)
        .eq("contact_id", contactId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (existingDeal?.id) {
        dealId = existingDeal.id;
        await admin
          .from("deals")
          .update({
            stage,
            value: dealValueDollars,
            next_action: nextAction,
            updated_at: new Date().toISOString(),
          })
          .eq("id", dealId);
      } else {
        const { data: createdDeal } = await admin
          .from("deals")
          .insert({
            org_id: orgId,
            contact_id: contactId,
            name: `${clinic.name} — ${planDef.name}`,
            value: dealValueDollars,
            stage,
            next_action: nextAction,
          })
          .select("id")
          .maybeSingle();
        dealId = createdDeal?.id ?? null;
      }
    }

    await admin
      .from("clinics")
      .update({
        crm_org_id: orgId,
        crm_deal_id: dealId,
      })
      .eq("id", clinic.id);
  } catch (err) {
    console.warn("[CRM Bridge] Non-fatal sync error:", err);
  }
}