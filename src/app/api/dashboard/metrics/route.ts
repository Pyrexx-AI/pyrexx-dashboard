/**
 * GET /api/dashboard/metrics?clinicId=...&range=7D|30D|90D
 * ───────────────────────────────────────────────────────────────
 * Computes KPIs, trend deltas, and chart series live from Retell's
 * HIPAA-BAA call API scoped strictly to `clinic.agent_id`.
 */
import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import { fetchClinicCallsFromRetell } from "@/lib/retell/retell-api";
import { computeDashboardMetrics, rangeToDays, type MetricsRange } from "@/lib/dashboard/metrics";

function isValidRange(value: string | null): value is MetricsRange {
  return value === "7D" || value === "30D" || value === "90D";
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
  const range: MetricsRange = isValidRange(rangeParam) ? rangeParam : "7D";

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, clinic_id")
    .eq("id", user.id)
    .single();

  const isAdmin = profile?.role === "admin";
  const isOwnClinic = profile?.clinic_id === clinicId;

  if (!isAdmin && !isOwnClinic) {
    return NextResponse.json({ error: "Forbidden: You cannot access another clinic's analytics." }, { status: 403 });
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

  const allInWindow = await fetchClinicCallsFromRetell(clinic?.agent_id, {
    sinceISO: new Date(previousStartMs).toISOString(),
    untilISO: new Date(nowMs).toISOString(),
    limit: 500,
    maxPages: 5,
  });

  const current = allInWindow.filter((r) => new Date(r.startedAt).getTime() >= currentStartMs);
  const previous = allInWindow.filter((r) => {
    const t = new Date(r.startedAt).getTime();
    return t >= previousStartMs && t < currentStartMs;
  });

  return NextResponse.json(computeDashboardMetrics(range, current, previous));
}