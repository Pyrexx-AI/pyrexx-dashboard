import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { fetchClinicCallsFromRetell } from "@/lib/retell/retell-api";
import { computeDashboardMetrics, rangeToDays, type MetricsRange } from "@/lib/dashboard/metrics";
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

  const rangeParam = req.nextUrl.searchParams.get("range");
  const range: MetricsRange =
    rangeParam === "30D" || rangeParam === "90D" ? rangeParam : "7D";

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, clinic_id")
    .eq("id", user.id)
    .single();

  const isAdmin = profile?.role === "admin";
  const isOwnClinic = profile?.clinic_id === clinicId;

  if (!isAdmin && !isOwnClinic) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const adminSupabase = createAdminClient();
  const { data: clinic } = await adminSupabase
    .from("clinics")
    .select("agent_id")
    .eq("id", clinicId)
    .maybeSingle();

  const days = rangeToDays(range);
  const nowMs = Date.now();
  const currentStartMs = nowMs - days * 86_400_000;
  const previousStartMs = currentStartMs - days * 86_400_000;

  const allCalls = await fetchClinicCallsFromRetell(clinic?.agent_id, {
    sinceISO: new Date(previousStartMs).toISOString(),
    untilISO: new Date(nowMs).toISOString(),
    limit: 500,
    maxPages: 5,
  });

  const current = allCalls.filter((r) => new Date(r.startedAt).getTime() >= currentStartMs);
  const previous = allCalls.filter((r) => {
    const t = new Date(r.startedAt).getTime();
    return t >= previousStartMs && t < currentStartMs;
  });

  const recent = allCalls.filter((c) => c.status === "Completed" || c.status === "Escalated").slice(0, 5);
  const confirmed = allCalls.filter((c) => c.status === "Confirmed" || c.outcome === "booked").slice(0, 5);
  const upcoming = allCalls
    .filter((c) => c.bookingTime && new Date(c.bookingTime).getTime() >= nowMs)
    .sort((a, b) => new Date(a.bookingTime!).getTime() - new Date(b.bookingTime!).getTime())
    .slice(0, 5);

  return NextResponse.json({
    recentCalls: recent.map(toMeeting),
    recentlyBooked: confirmed.map(toMeeting),
    upcomingBookings: upcoming.map(toMeeting),
    metrics: computeDashboardMetrics(range, current, previous),
  });
}