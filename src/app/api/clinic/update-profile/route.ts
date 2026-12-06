import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const clinicId = body?.clinicId as string | undefined;
  if (!clinicId) {
    return NextResponse.json({ error: "Missing clinicId" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, clinic_id")
    .eq("id", user.id)
    .single();

  const isAdmin = profile?.role === "admin";
  const isOwnClinic = profile?.clinic_id === clinicId;

  if (!isAdmin && !isOwnClinic) {
    return NextResponse.json({ error: "Forbidden: You cannot edit another clinic's profile." }, { status: 403 });
  }

  const updates: {
    name?: string;
    phone_number?: string;
    website?: string | null;
    receptionist_name?: string;
    notification_preferences?: {
      dailyDigest: boolean;
      missedCallSms: boolean;
      newBookingPush: boolean;
      weeklyReport: boolean;
    };
  } = {};

  if (typeof body?.name === "string" && body.name.trim()) updates.name = body.name.trim();
  if (typeof body?.phoneNumber === "string" && body.phoneNumber.trim()) updates.phone_number = body.phoneNumber.trim();
  if (typeof body?.website === "string") updates.website = body.website.trim() || null;
  if (typeof body?.receptionistName === "string" && body.receptionistName.trim()) {
    updates.receptionist_name = body.receptionistName.trim();
  }
  if (body?.notificationPreferences && typeof body.notificationPreferences === "object") {
    const np = body.notificationPreferences as Record<string, unknown>;
    updates.notification_preferences = {
      dailyDigest: Boolean(np.dailyDigest),
      missedCallSms: Boolean(np.missedCallSms),
      newBookingPush: Boolean(np.newBookingPush),
      weeklyReport: Boolean(np.weeklyReport),
    };
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No valid fields to update." }, { status: 400 });
  }

  const { data: updated, error } = await supabase
    .from("clinics")
    .update(updates)
    .eq("id", clinicId)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, clinic: updated });
}