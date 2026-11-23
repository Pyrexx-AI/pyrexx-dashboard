import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createCheckoutSession } from "@/lib/dodo/client";
import { getPlan } from "@/lib/plans";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { clinicId } = await req.json();
  if (!clinicId) {
    return NextResponse.json({ error: "Missing clinicId" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  const isAdmin = profile?.role === "admin";
  const isOwnClinic = profile?.clinic_id === clinicId;

  if (!isAdmin && !isOwnClinic) {
    return NextResponse.json({ error: "Not authorized for this clinic" }, { status: 403 });
  }

  const { data: clinic } = await supabase
    .from("clinics")
    .select("*")
    .eq("id", clinicId)
    .single();

  if (!clinic) {
    return NextResponse.json({ error: "Clinic not found" }, { status: 404 });
  }

  const plan = getPlan(clinic.plan_tier);
  const productId = process.env[plan.dodoProductIdEnvVar];
  const setupProductId = process.env.DODO_PRODUCT_ID_SETUP;

  if (!productId || (!clinic.setup_fee_paid && !setupProductId)) {
    console.error(`Missing Dodo product env vars (${plan.dodoProductIdEnvVar} / DODO_PRODUCT_ID_SETUP)`);
    return NextResponse.json({ error: "Billing is not fully configured for this plan yet" }, { status: 500 });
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
      returnUrl: `${origin}/?billing=success`,
    });

    return NextResponse.json({ checkoutUrl: session.checkoutUrl });
  } catch (err) {
    console.error("Dodo checkout creation failed:", err);
    return NextResponse.json({ error: "Could not create checkout session" }, { status: 500 });
  }
}