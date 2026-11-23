import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { fetchClinicCallsFromRetell } from "@/lib/retell/retell-api";
import type { CallRecord } from "@/lib/retell/types";
import type { Meeting } from "@/components/MeetingModal";

function toMeeting(record: CallRecord): Meeting {
  const displayTimestamp = record.bookingTime || record.startedAt;
  const parsedDate = displayTimestamp ? new Date(displayTimestamp) : null;
  const validTime =
    parsedDate && !Number.isNaN(parsedDate.getTime())
      ? parsedDate.toLocaleString("en-US", {
          weekday: "short",
          hour: "numeric",
          minute: "2-digit",
        })
      : "Recent";

  return {
    id: record.id,
    name: record.patientName,
    type: record.serviceType,
    time: validTime,
    status: record.status,
    transcriptPreview: record.transcriptPreview,
    bookedAt: record.outcome === "booked" ? "recently" : undefined,
  };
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

  const isAdmin = profile?.role === "admin";
  const isOwnClinic = profile?.clinic_id === clinicId;

  if (!isAdmin && !isOwnClinic) {
    return NextResponse.json(
      { error: "Forbidden: You cannot access another clinic's call records." },
      { status: 403 }
    );
  }

  const adminSupabase = createAdminClient();
  const { data: clinic } = await adminSupabase
    .from("clinics")
    .select("agent_id")
    .eq("id", clinicId)
    .maybeSingle();

  const allCalls = await fetchClinicCallsFromRetell(clinic?.agent_id, { limit: 100, maxPages: 1 });
  const now = Date.now();

  const recent = allCalls.filter((c) => c.status === "Completed" || c.status === "Escalated").slice(0, 5);
  const confirmed = allCalls.filter((c) => c.status === "Confirmed" || c.outcome === "booked").slice(0, 5);
  const upcoming = allCalls
    .filter((c) => c.bookingTime && new Date(c.bookingTime).getTime() >= now)
    .sort((a, b) => new Date(a.bookingTime!).getTime() - new Date(b.bookingTime!).getTime())
    .slice(0, 5);

  return NextResponse.json({
    recentCalls: recent.map(toMeeting),
    recentlyBooked: confirmed.map(toMeeting),
    upcomingBookings: upcoming.map(toMeeting),
  });
}