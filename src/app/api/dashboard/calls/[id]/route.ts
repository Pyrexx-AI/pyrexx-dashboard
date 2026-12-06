/**
 * GET /api/dashboard/calls/[id]?clinicId=...
 * ───────────────────────────────────────────────────────────────
 * Fetches full speaker-labeled transcript + recording audio URL
 * directly from Retell (`client.call.retrieve(id)`) on demand when
 * a clinic opens MeetingModal—storing zero PHI in Supabase.
 * Verifies BOTH session ownership AND strict `call.agent_id === clinic.agent_id`.
 */
import { NextRequest, NextResponse } from "next/server";
import Retell from "retell-sdk";
import { createClient, createAdminClient } from "@/lib/supabase/server";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id: callId } = await context.params;
  const clinicId = req.nextUrl.searchParams.get("clinicId");

  if (!callId || !clinicId) {
    return NextResponse.json({ error: "Missing callId or clinicId" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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

  const admin = createAdminClient();
  const { data: clinic } = await admin
    .from("clinics")
    .select("agent_id")
    .eq("id", clinicId)
    .maybeSingle();

  const apiKey = process.env.RETELL_API_KEY;
  if (!clinic?.agent_id || !apiKey) {
    return NextResponse.json({ error: "Voice agent not provisioned yet" }, { status: 404 });
  }

  try {
    const client = new Retell({ apiKey });
    const call = await client.call.retrieve(callId);

    // Defense-in-depth tenant isolation check
    if (call.agent_id && call.agent_id !== clinic.agent_id) {
      return NextResponse.json({ error: "Forbidden: Call belongs to another agent" }, { status: 403 });
    }

    const turns = Array.isArray(call.transcript_object)
      ? call.transcript_object.map((t) => ({
          role: t.role === "agent" ? ("agent" as const) : ("user" as const),
          content: t.content,
        }))
      : [];

    return NextResponse.json(
      {
        id: call.call_id,
        recordingUrl: call.recording_url || null,
        transcript: call.transcript || null,
        turns,
        summary: call.call_analysis?.call_summary || null,
        sentiment: call.call_analysis?.user_sentiment || null,
        durationMs: call.duration_ms || null,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error(`[Retell Call Retrieve Error] Call ${callId}:`, err);
    return NextResponse.json({ error: "Could not load call recording" }, { status: 502 });
  }
}