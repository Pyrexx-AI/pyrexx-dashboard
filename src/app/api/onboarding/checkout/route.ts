import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { createCheckoutSession } from "@/lib/dodo/client";
import { getPlan } from "@/lib/plans";

export async function POST(req: NextRequest) {
  const { clinicId } = await req.json();
  if (!clinicId) {
    return NextResponse.json({ error: "Missing clinicId" }, { status: 400 });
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

  const plan = getPlan(clinic.plan_tier);
  const productId = process.env[plan.dodoProductIdEnvVar];
  const setupProductId = process.env.DODO_PRODUCT_ID_SETUP;

  if (!productId || (!clinic.setup_fee_paid && !setupProductId)) {
    console.error(`Missing Dodo product env vars (${plan.dodoProductIdEnvVar} / DODO_PRODUCT_ID_SETUP)`);
    return NextResponse.json({ error: "Billing is not fully configured yet — contact support" }, { status: 500 });
  }

  const origin = req.nextUrl.origin;

  try {
    const session = await createCheckoutSession({
      clinicId: clinic.id,
      clinicName: clinic.name,
      contactEmail: clinic.contact_email,
      productId,
      setupProductId,
      includeSetupFee: !clinic.setup_fee_paid,
      returnUrl: `${origin}/signup/finish?clinicId=${clinic.id}`,
    });

    return NextResponse.json({ checkoutUrl: session.checkoutUrl, sessionId: session.sessionId });
  } catch (err) {
    console.error("Dodo checkout creation failed during onboarding:", err);
    return NextResponse.json({ error: "Could not create checkout session" }, { status: 500 });
  }
}