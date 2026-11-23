import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { syncClinicToAgencyCrm } from "@/lib/crm-bridge";

interface FinishBody {
  clinicId: string;
  password: string;
}

export async function POST(req: NextRequest) {
  let body: FinishBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { clinicId, password } = body;
  if (!clinicId || (password?.length ?? 0) < 8) {
    return NextResponse.json({ error: "Missing clinicId or password too short" }, { status: 400 });
  }

  const supabaseUrlRaw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrlRaw || !serviceRoleKey) {
    return NextResponse.json({ error: "Server missing Supabase credentials." }, { status: 500 });
  }

  const supabase = createAdminClient();

  const { data: clinic } = await supabase
    .from("clinics")
    .select("*")
    .eq("id", clinicId)
    .single();

  if (!clinic || clinic.status !== "onboarding") {
    return NextResponse.json({ error: "Clinic not found or already set up" }, { status: 404 });
  }

  const { count: existingProfiles } = await supabase
    .from("profiles")
    .select("*", { count: "exact", head: true })
    .eq("clinic_id", clinicId);

  if (existingProfiles && existingProfiles > 0) {
    return NextResponse.json({ error: "This clinic has already completed signup" }, { status: 409 });
  }

  const supabaseUrl = supabaseUrlRaw.replace(/\/$/, "");

  try {
    const authRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      body: JSON.stringify({
        email: clinic.contact_email,
        password,
        email_confirm: true,
        user_metadata: {
          clinic_id: clinic.id,
          role: "owner",
          full_name: clinic.name,
        },
      }),
      cache: "no-store",
    });

    if (!authRes.ok) {
      const errorText = await authRes.text();
      console.error("Failed to create auth user (Direct API):", errorText);

      let errorMessage = "Could not create account.";
      try {
        const errorJson = JSON.parse(errorText);
        errorMessage = errorJson.msg || errorJson.message || errorMessage;

        if (errorMessage.toLowerCase().includes("database error creating new user")) {
          return NextResponse.json({ error: errorMessage, requiresDbFix: true }, { status: 500 });
        }
        if (
          errorMessage.toLowerCase().includes("already registered") ||
          errorMessage.toLowerCase().includes("already exists")
        ) {
          return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
        }
      } catch {
        // non-JSON response
      }

      return NextResponse.json({ error: errorMessage }, { status: authRes.status });
    }

    const authData = await authRes.json();

    await supabase.from("profiles").upsert({
      id: authData.id,
      clinic_id: clinic.id,
      role: "owner",
      full_name: clinic.name,
    });

    const { data: updatedClinic } = await supabase
      .from("clinics")
      .update({ status: "pending_setup" })
      .eq("id", clinic.id)
      .select("*")
      .single();

    await syncClinicToAgencyCrm({
      clinic: updatedClinic ?? clinic,
      stage: clinic.subscription_status === "active" ? "Active Client" : "Onboarding",
      nextAction:
        clinic.subscription_status === "active"
          ? "Complete 14-business-day EMR integration & voice QA"
          : "Follow up on pending subscription activation",
    });

    return NextResponse.json({ success: true });
  } catch (networkError) {
    console.error("Network crash during Auth fetch:", networkError);
    return NextResponse.json(
      { error: "Network error creating your account. Please try again or contact support." },
      { status: 500 }
    );
  }
}