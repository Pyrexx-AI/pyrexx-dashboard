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
  const { data: clinic } = await admin
    .from("clinics")
    .select("id, name, referral_code")
    .eq("id", clinicId)
    .single();

  if (!clinic) {
    return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  }

  let code = clinic.referral_code;
  if (!code) {
    code = buildReferralCode(clinic.name);
    await admin.from("clinics").update({ referral_code: code }).eq("id", clinic.id);
  }

  const { data: referrals } = await admin
    .from("clinic_referrals")
    .select("id, referred_clinic_name, status, created_at")
    .eq("referrer_clinic_id", clinic.id)
    .order("created_at", { ascending: false });

  const origin = req.nextUrl.origin;

  return NextResponse.json({
    referralCode: code,
    referralUrl: `${origin}/signup?ref=${encodeURIComponent(code)}`,
    referrals: referrals || [],
  });
}