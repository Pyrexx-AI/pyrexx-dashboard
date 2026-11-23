/**
 * Retell payload -> CallRecord normalization
 * ───────────────────────────────────────────────────────────────
 * Extracts patient name, service type, booking time, status, and
 * outcome from Retell's `call_analysis.custom_analysis_data` first,
 * falling back to `retell_llm_dynamic_variables`.
 */

import type { CallRecord, RetellCall, RetellWebhookEvent } from "./types";

function resolveClinicId(call: RetellCall): string | null {
  const fromMetadata = call.metadata?.["clinic_id"];
  const fromDynamic = call.retell_llm_dynamic_variables?.["clinic_id"];
  if (typeof fromMetadata === "string" && fromMetadata) return fromMetadata;
  if (typeof fromDynamic === "string" && fromDynamic) return fromDynamic;
  return null;
}

function readStringField(
  custom: Record<string, unknown> | undefined,
  dyn: Record<string, string>,
  keys: string[]
): string | undefined {
  for (const key of keys) {
    const customVal = custom?.[key];
    if (typeof customVal === "string" && customVal.trim()) return customVal.trim();
    const dynVal = dyn[key];
    if (typeof dynVal === "string" && dynVal.trim()) return dynVal.trim();
  }
  return undefined;
}

function resolveStatus(event: RetellWebhookEvent, call: RetellCall): CallRecord["status"] {
  const sentiment = call.call_analysis?.user_sentiment;
  const customOutcome = call.call_analysis?.custom_analysis_data?.["outcome"];

  if (event === "call_analyzed") {
    if (customOutcome === "escalated" || sentiment === "Negative") return "Escalated";
    if (customOutcome === "booked") return "Confirmed";
    return "Completed";
  }
  if (event === "call_ended") return "Completed";
  return "Completed";
}

function resolveOutcome(call: RetellCall): CallRecord["outcome"] {
  const custom = call.call_analysis?.custom_analysis_data?.["outcome"];
  if (custom === "booked" || custom === "callback_requested" || custom === "escalated") {
    return custom;
  }
  return "no_action";
}

export function mapRetellCallToRecord(
  event: RetellWebhookEvent,
  call: RetellCall
): CallRecord {
  const dyn = call.retell_llm_dynamic_variables ?? {};
  const custom = call.call_analysis?.custom_analysis_data;

  const patientName =
    readStringField(custom, dyn, ["patient_name", "caller_name"]) || "Unknown Caller";
  const serviceType =
    readStringField(custom, dyn, ["service_requested", "service_type"]) || "General Inquiry";
  const bookingTime = readStringField(custom, dyn, ["booking_time", "appointment_time"]);

  const startedAt = call.start_timestamp
    ? new Date(call.start_timestamp).toISOString()
    : new Date().toISOString();

  const summary = call.call_analysis?.call_summary;
  const transcriptPreview =
    summary?.slice(0, 220) ||
    call.transcript?.slice(0, 220) ||
    undefined;

  return {
    id: call.call_id,
    clinicId: resolveClinicId(call),
    patientName,
    serviceType,
    status: resolveStatus(event, call),
    outcome: resolveOutcome(call),
    startedAt,
    durationMs: call.duration_ms,
    transcript: call.transcript,
    transcriptPreview,
    bookingTime,
    recordingUrl: call.recording_url,
  };
}