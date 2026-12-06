import { NextRequest, NextResponse } from "next/server";
import Retell from "retell-sdk";
import { createClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/types/database";

type ClinicUpdate = Database["public"]["Tables"]["clinics"]["Update"];

export const ALLOWED_VOICES = [
  { id: "11labs-Cimo", label: "Sarah — Warm & Professional (US English)" },
  { id: "11labs-Adrian", label: "Adrian — Calm & Reassuring (US English)" },
  { id: "11labs-Hailey", label: "Claire — Crisp & Executive (US English)" },
] as const;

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
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const receptionistName =
    typeof body?.receptionistName === "string" ? body.receptionistName.trim().slice(0, 60) : undefined;
  const greetingScript =
    typeof body?.greetingScript === "string" ? body.greetingScript.trim().slice(0, 400) : undefined;
  const voiceId =
    typeof body?.voiceId === "string" && ALLOWED_VOICES.some((v) => v.id === body.voiceId)
      ? (body.voiceId as string)
      : undefined;
  const businessHours =
    Array.isArray(body?.businessHours) ? body.businessHours.slice(0, 7) : undefined;

  const updates: ClinicUpdate = {
    updated_at: new Date().toISOString(),
  };

  if (receptionistName) updates.receptionist_name = receptionistName;
  if (greetingScript !== undefined) updates.greeting_override = greetingScript || null;
  if (voiceId) updates.voice_id = voiceId;
  if (businessHours) updates.business_hours = businessHours as unknown as Json;

  let { data: clinic, error: dbErr } = await supabase
    .from("clinics")
    .update(updates)
    .eq("id", clinicId)
    .select("*")
    .single();

  // Defensive fallback: if any column is missing in the database table, retry with standard baseline columns
  if (dbErr?.code === "42703") {
    console.warn(`[Update Voice Agent] DB schema notice (code: 42703) — retrying with baseline columns.`);
    const fallbackUpdates: ClinicUpdate = {
      updated_at: new Date().toISOString(),
      ...(receptionistName ? { receptionist_name: receptionistName } : {}),
      ...(businessHours ? { business_hours: businessHours as unknown as Json } : {}),
    };

    const retry = await supabase
      .from("clinics")
      .update(fallbackUpdates)
      .eq("id", clinicId)
      .select("*")
      .single();

    clinic = retry.data;
    dbErr = retry.error;
  }

  if (dbErr || !clinic) {
    return NextResponse.json({ error: dbErr?.message || "Update failed" }, { status: 500 });
  }

  // Sync live with Retell if agent_id is provisioned
  const retellKey = process.env.RETELL_API_KEY;
  if (clinic.agent_id && retellKey) {
    try {
      const client = new Retell({ apiKey: retellKey });
      const agent = await client.agent.retrieve(clinic.agent_id);

      await client.agent.update(clinic.agent_id, {
        ...(receptionistName ? { agent_name: `${clinic.name} — ${receptionistName}` } : {}),
        ...(voiceId ? { voice_id: voiceId } : {}),
      });

      const engine = agent.response_engine as { type?: string; llm_id?: string } | undefined;
      if (engine?.type === "retell-llm" && engine.llm_id) {
        const effectiveBegin =
          greetingScript ||
          clinic.greeting_override ||
          `Thank you for calling ${clinic.name}, this is ${clinic.receptionist_name}, your AI receptionist. How can I help you today?`;

        await client.llm.update(engine.llm_id, {
          begin_message: effectiveBegin,
          default_dynamic_variables: {
            clinic_id: clinic.id,
            clinic_name: clinic.name,
            receptionist_name: clinic.receptionist_name,
          },
        });
      }
    } catch (retellErr) {
      console.warn(`[Retell Live Update Warning] Clinic ${clinicId}:`, retellErr);
    }
  }

  return NextResponse.json({ success: true, clinic });
}