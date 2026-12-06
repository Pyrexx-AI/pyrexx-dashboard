import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/plans";
import type { CrmProvider, PlanTier, Database } from "@/types/database";

type ClinicInsert = Database["public"]["Tables"]["clinics"]["Insert"];

interface SignedDoc {
  documentType: string;
  documentVersion: string;
  signerName: string;
  signerTitle?: string;
}

interface OnboardingStartBody {
  resumableClinicId?: string | null;
  referralCode?: string | null;
  clinicName: string;
  website: string | null;
  phoneNumber: string;
  escalationPhoneNumber?: string | null;
  contactEmail: string;
  crmProvider: CrmProvider;
  crmOtherName: string | null;
  receptionistName: string;
  planTier: PlanTier;
  signedDocuments: SignedDoc[];
}

function normalizeLast10(phone: string | null | undefined): string {
  return (phone || "").replace(/\D/g, "").slice(-10);
}

export async function POST(req: NextRequest) {
  let body: OnboardingStartBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const {
    resumableClinicId,
    referralCode,
    clinicName,
    website,
    phoneNumber,
    escalationPhoneNumber,
    contactEmail,
    crmProvider,
    crmOtherName,
    receptionistName,
    planTier,
    signedDocuments,
  } = body;

  if (
    !clinicName?.trim() ||
    !phoneNumber?.trim() ||
    !contactEmail?.trim() ||
    !receptionistName?.trim() ||
    !crmProvider ||
    !planTier ||
    !Array.isArray(signedDocuments) ||
    signedDocuments.length === 0
  ) {
    return NextResponse.json({ error: "Missing or invalid required fields" }, { status: 400 });
  }

  if (planTier === "usage_based") {
    return NextResponse.json({ error: "That plan isn't available yet" }, { status: 400 });
  }

  const cleanEmail = contactEmail.trim().toLowerCase();
  const mainDigits = normalizeLast10(phoneNumber);
  const escDigits = normalizeLast10(escalationPhoneNumber);

  if (escalationPhoneNumber?.trim() && escDigits && escDigits === mainDigits) {
    return NextResponse.json(
      { error: "Escalation number must be different from your clinic's main phone number to prevent call-forwarding loops." },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const plan = getPlan(planTier);

  let referredByClinicId: string | null = null;
  const cleanRefCode = referralCode?.trim().toUpperCase();
  if (cleanRefCode) {
    try {
      const { data: refClinic } = await supabase
        .from("clinics")
        .select("id")
        .eq("referral_code", cleanRefCode)
        .maybeSingle();

      if (refClinic?.id) {
        referredByClinicId = refClinic.id;
      }
    } catch {
      referredByClinicId = null;
    }
  }

  const clinicPayload: ClinicInsert = {
    name: clinicName.trim(),
    website: website?.trim() || null,
    phone_number: phoneNumber.trim(),
    escalation_phone_number: escalationPhoneNumber?.trim() || null,
    contact_email: cleanEmail,
    crm_provider: crmProvider,
    crm_other_name: crmProvider === "other" ? crmOtherName?.trim() || null : null,
    receptionist_name: receptionistName.trim(),
    plan_tier: planTier,
    plan_price_cents: plan?.priceCents || 0,
    status: "onboarding" as const,
    referred_by_clinic_id: referredByClinicId,
  };

  let clinicId: string | null = null;

  if (resumableClinicId) {
    const { data: existingClinic } = await supabase
      .from("clinics")
      .select("id, contact_email, status")
      .eq("id", resumableClinicId)
      .maybeSingle();

    const { count: profileCount } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("clinic_id", resumableClinicId);

    if (
      existingClinic &&
      existingClinic.status === "onboarding" &&
      existingClinic.contact_email === cleanEmail &&
      (!profileCount || profileCount === 0)
    ) {
      let { data: updated, error: updateErr } = await supabase
        .from("clinics")
        .update({ ...clinicPayload, updated_at: new Date().toISOString() })
        .eq("id", existingClinic.id)
        .select("id")
        .single();

      if (updateErr?.code === "22P02" || updateErr?.code === "42703") {
        console.warn(`[Onboarding] Resume fallback applied (code: ${updateErr.code}).`);
        const { referred_by_clinic_id: _ignored, ...safePayload } = clinicPayload;
        const retry = await supabase
          .from("clinics")
          .update({
            ...safePayload,
            crm_provider: "other",
            crm_other_name: crmOtherName?.trim() || crmProvider,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingClinic.id)
          .select("id")
          .single();
        updated = retry.data;
        updateErr = retry.error;
      }

      if (!updateErr && updated) {
        clinicId = updated.id;
      }
    }
  }

  if (!clinicId) {
    let { data: clinic, error: clinicError } = await supabase
      .from("clinics")
      .insert(clinicPayload)
      .select("id")
      .single();

    if (clinicError?.code === "22P02" || clinicError?.code === "42703") {
      console.warn(`[Onboarding] Insert fallback applied (code: ${clinicError.code}).`);
      const { referred_by_clinic_id: _ignored, ...safePayload } = clinicPayload;
      const retry = await supabase
        .from("clinics")
        .insert({
          ...safePayload,
          crm_provider: "other",
          crm_other_name: crmOtherName?.trim() || crmProvider,
        })
        .select("id")
        .single();
      clinic = retry.data;
      clinicError = retry.error;
    }

    if (clinicError || !clinic) {
      console.error("Failed to create clinic in DB:", clinicError);
      if (clinicError?.code === "23505") {
        return NextResponse.json(
          { error: "An account or clinic with this email already exists." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "Could not create clinic record. Please try again." },
        { status: 500 }
      );
    }
    clinicId = clinic.id;
  }

  if (referredByClinicId && cleanRefCode) {
    try {
      await supabase.from("clinic_referrals").insert({
        referrer_clinic_id: referredByClinicId,
        referred_clinic_id: clinicId,
        referred_clinic_name: clinicName.trim(),
        referral_code: cleanRefCode,
        status: "pending",
      });
    } catch (refInsertErr) {
      console.warn("[Onboarding Referral Tracking Notice]:", refInsertErr);
    }
  }

  const agreementRows = signedDocuments.map((doc) => ({
    clinic_id: clinicId!,
    document_type: doc.documentType,
    document_version: doc.documentVersion,
    signer_name: doc.signerName.trim(),
    signer_title: doc.signerTitle?.trim() || null,
    ip_address: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null,
  }));

  const { error: agreementsError } = await supabase
    .from("signed_agreements")
    .insert(agreementRows);

  if (agreementsError) {
    console.error(`Failed to record signed_agreements for clinic ${clinicId}:`, agreementsError);
  }

  return NextResponse.json({ success: true, clinicId });
}