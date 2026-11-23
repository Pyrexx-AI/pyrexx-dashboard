import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createBillingPortalSession } from "@/lib/dodo/client";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { clinicId } = await req.json().catch(() => ({ clinicId: undefined }));
  if (!clinicId) {
    return NextResponse.json({ error: "Missing clinicId" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, clinic_id")
    .eq("id", user.id)
    .single();

  const isAdmin = profile?.role === "admin";
  const isOwnOwner = profile?.clinic_id === clinicId && profile?.role === "owner";

  if (!isAdmin && !isOwnOwner) {
    return NextResponse.json(
      { error: "Only the clinic owner can manage billing." },
      { status: 403 }
    );
  }

  const { data: clinic } = await supabase
    .from("clinics")
    .select("dodo_customer_id")
    .eq("id", clinicId)
    .single();

  if (!clinic?.dodo_customer_id) {
    return NextResponse.json(
      { error: "No billing customer record found yet. Complete initial subscription checkout first." },
      { status: 400 }
    );
  }

  try {
    const origin = req.nextUrl.origin;
    const { portalUrl } = await createBillingPortalSession(
      clinic.dodo_customer_id,
      `${origin}/?tab=profile`
    );
    return NextResponse.json({ portalUrl });
  } catch (err) {
    console.error("Failed to open Dodo billing portal:", err);
    return NextResponse.json({ error: "Could not open billing portal" }, { status: 500 });
  }
}