import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

function buildReferralCode(clinicName: string): string {
  const prefix = clinicName
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, "X");
  const suffix = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `PX-${prefix}-${suffix}`;
}

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const clinicId = req.nextUrl.searchParams.get("clinicId");
  if (!clinicId) {
    return NextResponse.json({ error: "Missing clinicId" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, clinic_id")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin" && profile?.clinic_id !== clinicId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();

  let clinicName = "Clinic";
  let referralCode = buildReferralCode(clinicName);

  try {
    const { data: clinic, error: clinicErr } = await admin
      .from("clinics")
      .select("id, name, referral_code")
      .eq("id", clinicId)
      .maybeSingle();

    if (!clinicErr && clinic) {
      clinicName = clinic.name;
      if (clinic.referral_code) {
        referralCode = clinic.referral_code;
      } else {
        referralCode = buildReferralCode(clinic.name);
        await admin
          .from("clinics")
          .update({ referral_code: referralCode })
          .eq("id", clinic.id);
      }
    } else {
      const { data: fallbackClinic } = await admin
        .from("clinics")
        .select("id, name")
        .eq("id", clinicId)
        .maybeSingle();
      if (fallbackClinic) {
        clinicName = fallbackClinic.name;
        referralCode = buildReferralCode(fallbackClinic.name);
      }
    }
  } catch {
    referralCode = buildReferralCode(clinicName);
  }

  let referralsList: Array<{ id: string; referred_clinic_name: string; status: string; created_at: string }> = [];
  try {
    const { data: referrals, error: refErr } = await admin
      .from("clinic_referrals")
      .select("id, referred_clinic_name, status, created_at")
      .eq("referrer_clinic_id", clinicId)
      .order("created_at", { ascending: false });

    if (!refErr && referrals) {
      referralsList = referrals;
    }
  } catch {
    referralsList = [];
  }

  const origin = req.nextUrl.origin;

  return NextResponse.json({
    referralCode,
    referralUrl: `${origin}/signup?ref=${encodeURIComponent(referralCode)}`,
    referrals: referralsList,
  });
}