/**
 * GET /api/clinic/export-data?clinicId=...
 * ───────────────────────────────────────────────────────────────
 * Exports real call records fetched directly from Retell's HIPAA-BAA
 * API with CWE-1236 Spreadsheet Formula Injection neutralization.
 */
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { fetchClinicCallsFromRetell } from "@/lib/retell/retell-api";

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let str = String(value);

  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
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
      { error: "Forbidden: You cannot export another clinic's data." },
      { status: 403 }
    );
  }

  const adminSupabase = createAdminClient();
  const { data: clinic } = await adminSupabase
    .from("clinics")
    .select("agent_id")
    .eq("id", clinicId)
    .maybeSingle();

  const since = new Date(Date.now() - 365 * 86_400_000).toISOString();
  const records = await fetchClinicCallsFromRetell(clinic?.agent_id, {
    sinceISO: since,
    untilISO: new Date().toISOString(),
    limit: 500,
    maxPages: 5,
  });

  const header = [
    "Started At",
    "Patient Name",
    "Service Type",
    "Status",
    "Outcome",
    "Duration (seconds)",
    "Booking Time",
    "Transcript Summary",
  ];

  const rows = records.map((r) => [
    r.startedAt,
    r.patientName,
    r.serviceType,
    r.status,
    r.outcome ?? "",
    r.durationMs ? Math.round(r.durationMs / 1000) : "",
    r.bookingTime ?? "",
    r.transcriptPreview ?? "",
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map(csvEscape).join(","))
    .join("\r\n");

  const filename = `call-records-${new Date().toISOString().slice(0, 10)}.csv`;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });
}