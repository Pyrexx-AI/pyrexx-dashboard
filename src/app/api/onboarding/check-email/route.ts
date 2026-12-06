import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function POST(req: NextRequest) {
  let email: string | undefined;

  try {
    const body = await req.json();
    email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : undefined;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!email || !isValidEmail(email)) {
    return NextResponse.json({ error: "A valid email address is required." }, { status: 400 });
  }

  const supabase = createAdminClient();
  const supabaseUrlRaw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    // 1. Check Auth users first — if a login already exists, send them to /login
    let authUserExists = false;
    if (supabaseUrlRaw && serviceRoleKey) {
      const supabaseUrl = supabaseUrlRaw.replace(/\/$/, "");
      const authRes = await fetch(
        `${supabaseUrl}/auth/v1/admin/users?filter=${encodeURIComponent(email)}`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
          },
          cache: "no-store",
        }
      );

      if (authRes.ok) {
        const authData = await authRes.json();
        const users = authData?.users || (Array.isArray(authData) ? authData : []);
        authUserExists = users.some(
          (u: { email?: string }) => typeof u.email === "string" && u.email.toLowerCase() === email
        );
      }
    }

    if (authUserExists) {
      return NextResponse.json({ exists: true });
    }

    // 2. Check clinics table: if clinic is still in 'onboarding' with 0 profiles, allow seamless resume!
    const { data: clinic } = await supabase
      .from("clinics")
      .select("id, name, website, phone_number, escalation_phone_number, crm_provider, crm_other_name, receptionist_name, plan_tier, status")
      .eq("contact_email", email)
      .maybeSingle();

    if (clinic) {
      const { count: profileCount } = await supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("clinic_id", clinic.id);

      if ((profileCount && profileCount > 0) || clinic.status !== "onboarding") {
        return NextResponse.json({ exists: true });
      }

      return NextResponse.json({
        exists: false,
        resumableClinicId: clinic.id,
        clinicSnapshot: {
          clinicName: clinic.name,
          website: clinic.website || "",
          phoneNumber: clinic.phone_number,
          escalationPhoneNumber: clinic.escalation_phone_number || "",
          crmProvider: clinic.crm_provider,
          crmOtherName: clinic.crm_other_name || "",
          receptionistName: clinic.receptionist_name,
          planTier: clinic.plan_tier,
        },
      });
    }

    return NextResponse.json({ exists: false });
  } catch (err) {
    console.error("Email pre-check error:", err);
    return NextResponse.json({ exists: false });
  }
}