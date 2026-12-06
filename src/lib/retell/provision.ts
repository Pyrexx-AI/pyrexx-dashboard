import Retell from "retell-sdk";
import { createAdminClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type Clinic = Database["public"]["Tables"]["clinics"]["Row"];

function getClient() {
  return new Retell({ apiKey: process.env.RETELL_API_KEY! });
}

const DEFAULT_VOICE_ID = process.env.RETELL_DEFAULT_VOICE_ID || "11labs-Cimo";

function normalizeLast10Digits(phone: string | null | undefined): string {
  if (!phone) return "";
  return phone.replace(/\D/g, "").slice(-10);
}

function resolveWebhookUrl(): string | undefined {
  const base =
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined);

  if (!base) return undefined;
  return `${base.replace(/\/$/, "")}/api/webhooks/retell`;
}

function buildSystemPrompt(clinic: Clinic, hasDistinctEscalation: boolean): string {
  const crmLine =
    clinic.crm_provider === "none"
      ? "This clinic does not yet use scheduling software — take a message and confirm a callback time instead of attempting to book directly."
      : `This clinic uses ${clinic.crm_other_name || clinic.crm_provider} for scheduling. Booking tools will be attached separately by the agency.`;

  const escalationInstruction = hasDistinctEscalation
    ? "If a caller describes a medical emergency or urgently requests a human staff member, use the transfer_to_staff tool immediately."
    : "If a caller describes a medical emergency, instruct them immediately to hang up and dial 911 (or 988 for a mental health crisis). Otherwise capture their name, callback number, and urgency level for an immediate staff callback.";

  return `You are ${clinic.receptionist_name}, the empathetic, human-like AI phone receptionist for ${clinic.name}.

Always begin by identifying yourself clearly as the clinic's AI receptionist:
"${clinic.greeting_override || `Thank you for calling ${clinic.name}, this is ${clinic.receptionist_name}, your AI receptionist. How can I help you today?`}"

${crmLine}

${escalationInstruction}
Keep responses concise, warm, and natural for a phone conversation. Confirm appointment times and names before ending the call.`;
}

export interface ProvisionResult {
  success: boolean;
  agentId?: string;
  phoneNumber?: string;
  llmId?: string;
  error?: string;
}

export async function provisionAiReceptionistAgent(clinic: Clinic): Promise<ProvisionResult> {
  const supabase = createAdminClient();
  const client = getClient();

  let createdLlmId: string | null = null;
  let createdAgentId: string | null = null;

  try {
    const mainDigits = normalizeLast10Digits(clinic.phone_number);
    const escDigits = normalizeLast10Digits(clinic.escalation_phone_number);

    const hasDistinctEscalation = Boolean(
      clinic.escalation_phone_number && escDigits && escDigits !== mainDigits
    );

    const generalTools: NonNullable<Parameters<typeof client.llm.create>[0]["general_tools"]> = hasDistinctEscalation
      ? [
          {
            type: "transfer_call",
            name: "transfer_to_staff",
            description: "Use when caller has an urgent medical concern or asks for a human.",
            transfer_destination: {
              type: "predefined",
              number: clinic.escalation_phone_number!.trim(),
            },
            transfer_option: { type: "warm_transfer" },
          },
        ]
      : [];

    const chosenVoiceId = clinic.voice_id || DEFAULT_VOICE_ID;

    const llm = await client.llm.create({
      model: "gpt-4.1",
      general_prompt: buildSystemPrompt(clinic, hasDistinctEscalation),
      begin_message:
        clinic.greeting_override ||
        `Thank you for calling ${clinic.name}, this is ${clinic.receptionist_name}, your AI receptionist. How can I help you today?`,
      ...(generalTools.length > 0 ? { general_tools: generalTools } : {}),
      default_dynamic_variables: {
        clinic_id: clinic.id,
        clinic_name: clinic.name,
        receptionist_name: clinic.receptionist_name,
      },
    });
    createdLlmId = llm.llm_id;

    const webhookUrl = resolveWebhookUrl();

    const agent = await client.agent.create({
      agent_name: `${clinic.name} — ${clinic.receptionist_name}`,
      voice_id: chosenVoiceId,
      response_engine: { type: "retell-llm", llm_id: llm.llm_id },
      ...(webhookUrl
        ? {
            webhook_url: webhookUrl,
            webhook_events: ["call_started", "call_ended", "call_analyzed"],
          }
        : {}),
      post_call_analysis_data: [
        {
          type: "string",
          name: "patient_name",
          description: "The caller's full name if mentioned during the call.",
        },
        {
          type: "string",
          name: "service_requested",
          description: "Primary clinical service or inquiry topic (e.g., Botox Consult, New Patient Exam, GLP-1 Consult).",
        },
        {
          type: "string",
          name: "booking_time",
          description: "ISO-8601 timestamp of any scheduled appointment, if confirmed.",
        },
        {
          type: "enum",
          name: "outcome",
          description: "Final outcome of the inbound phone call.",
          choices: ["booked", "callback_requested", "escalated", "no_action"],
        },
      ],
    });
    createdAgentId = agent.agent_id;

    const areaCodeMatch = clinic.phone_number.match(/^\+?1?(\d{3})/);
    const areaCode = areaCodeMatch ? parseInt(areaCodeMatch[1], 10) : undefined;

    let phoneNumberRecord;
    try {
      phoneNumberRecord = await client.phoneNumber.create({
        area_code: areaCode,
        nickname: `${clinic.name} (Pyrexx shadow number)`,
        inbound_agents: [{ agent_id: agent.agent_id, weight: 1 }],
      });
    } catch (areaCodeErr) {
      console.warn(`[Provisioning] Area code ${areaCode} unavailable. Retrying global inventory...`, areaCodeErr);
      phoneNumberRecord = await client.phoneNumber.create({
        nickname: `${clinic.name} (Pyrexx shadow number - fallback)`,
        inbound_agents: [{ agent_id: agent.agent_id, weight: 1 }],
      });
    }

    await supabase
      .from("clinics")
      .update({
        agent_id: agent.agent_id,
        agent_phone_number: phoneNumberRecord.phone_number,
        agent_provisioning_status: "provisioned",
        agent_provisioning_error: hasDistinctEscalation
          ? null
          : "Provisioned without warm transfer: set a distinct Escalation Phone Number to enable live staff transfers.",
      })
      .eq("id", clinic.id);

    return {
      success: true,
      agentId: agent.agent_id,
      phoneNumber: phoneNumberRecord.phone_number,
      llmId: llm.llm_id,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Telephony provisioning failed";
    console.error(`[Provisioning Error] Clinic ${clinic.id}:`, message);

    await Promise.allSettled([
      createdAgentId ? client.agent.delete(createdAgentId) : Promise.resolve(),
      createdLlmId ? client.llm.delete(createdLlmId) : Promise.resolve(),
    ]);

    await supabase
      .from("clinics")
      .update({ agent_provisioning_status: "failed", agent_provisioning_error: message })
      .eq("id", clinic.id);

    return { success: false, error: message };
  }
}