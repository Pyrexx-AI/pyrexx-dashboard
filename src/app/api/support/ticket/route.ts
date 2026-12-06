import { NextRequest, NextResponse } from "next/server";
import { createClient, createAdminClient } from "@/lib/supabase/server";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Lightweight per-instance sliding-window limiter for public onboarding support
const hits = new Map<string, number[]>();
function checkRateLimit(key: string, max = 6, windowMs = 60_000): boolean {
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) return false;
  list.push(now);
  hits.set(key, list);
  return true;
}

interface CrmSupportClient {
  from(table: string): {
    select(cols: string): CrmSupportQuery;
    insert(vals: Record<string, unknown>): CrmSupportQuery;
    update(vals: Record<string, unknown>): CrmSupportQuery;
  };
}
interface CrmSupportQuery {
  eq(col: string, val: string): CrmSupportQuery;
  order(col: string, opts: { ascending: boolean }): CrmSupportQuery;
  limit(n: number): CrmSupportQuery;
  select(cols: string): CrmSupportQuery;
  maybeSingle(): Promise<{ data: { id: string } | null }>;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anonymous";
  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Too many support requests. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const sourceApp = String(body.sourceApp || "app.pyrexxai.com").slice(0, 60);
  const clinicId = typeof body.clinicId === "string" && body.clinicId ? body.clinicId : null;
  const email = String(body.email || "").trim().toLowerCase();
  const name = String(body.name || "").trim().slice(0, 120);
  const subject = String(body.subject || "Onboarding / Dashboard Support Request").trim().slice(0, 180);
  const message = String(body.message || "").trim().slice(0, 3000);
  const diagnostics =
    body.diagnostics && typeof body.diagnostics === "object"
      ? (body.diagnostics as Record<string, unknown>)
      : {};

  if (!email || !EMAIL_RE.test(email) || !message) {
    return NextResponse.json(
      { error: "Please provide a valid email address and describe your issue." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();

  // If authenticated, enrich with verified profile clinic_id
  let resolvedClinicId = clinicId;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user && !resolvedClinicId) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("clinic_id")
        .eq("id", user.id)
        .maybeSingle();
      resolvedClinicId = profile?.clinic_id ?? null;
    }
  } catch {
    // Public onboarding context — no session required
  }

  let clinicSnapshot: Record<string, unknown> = {};
  if (resolvedClinicId) {
    const { data: clinic } = await admin
      .from("clinics")
      .select("name, status, subscription_status, agent_provisioning_status, crm_provider, plan_tier")
      .eq("id", resolvedClinicId)
      .maybeSingle();
    if (clinic) {
      clinicSnapshot = clinic as unknown as Record<string, unknown>;
    }
  }

  const combinedDiagnostics = {
    ...diagnostics,
    ...clinicSnapshot,
    submitted_by_name: name || null,
  };

  // 1. Persist ticket in shared support_tickets table
  const { data: ticket, error: insertErr } = await admin
    .from("support_tickets")
    .insert({
      source_app: sourceApp,
      clinic_id: resolvedClinicId,
      email,
      subject,
      message,
      diagnostics: combinedDiagnostics as unknown as never,
      status: "open",
    })
    .select("id")
    .single();

  if (insertErr) {
    console.error("[Support Ticket DB Error]:", insertErr);
  }

  // 2. Mirror into crm.pyrexxai.com inbox thread so agency ops sees it immediately
  try {
    const crm = admin as unknown as CrmSupportClient;
    const { data: agencyOrg } = await crm
      .from("organizations")
      .select("id")
      .eq("type", "agency")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (agencyOrg?.id) {
      const orgId = agencyOrg.id;
      const { data: existingContact } = await crm
        .from("contacts")
        .select("id")
        .eq("org_id", orgId)
        .eq("email", email)
        .maybeSingle();

      let contactId = existingContact?.id ?? null;
      if (!contactId) {
        const parts = (name || email.split("@")[0]).split(/\s+/);
        const { data: createdContact } = await crm
          .from("contacts")
          .insert({
            org_id: orgId,
            first_name: parts[0] || "Client",
            last_name: parts.slice(1).join(" ") || "Support",
            email,
            type: "client",
            stage: "Onboarding",
          })
          .select("id")
          .maybeSingle();
        contactId = createdContact?.id ?? null;
      }

      if (contactId) {
        const { data: createdThread } = await crm
          .from("threads")
          .insert({
            org_id: orgId,
            contact_id: contactId,
            channel: "email",
            subject: `[Support] ${subject}`,
            is_unread: true,
            preview: message.slice(0, 100),
          })
          .select("id")
          .maybeSingle();

        if (createdThread?.id) {
          await crm
            .from("messages")
            .insert({
              thread_id: createdThread.id,
              direction: "inbound",
              content: `<p>${escapeHtml(message)}</p><pre>${escapeHtml(JSON.stringify(combinedDiagnostics, null, 2))}</pre>`,
            })
            .select("id")
            .maybeSingle();
        }
      }
    }
  } catch (crmErr) {
    console.warn("[Support Ticket CRM Mirror Warning]:", crmErr);
  }

  // 3. Dispatch formatted email directly to support@pyrexxai.com via Resend REST API
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const html = `
      <div style="font-family: sans-serif; padding: 24px; max-width: 600px; border: 1px solid #E5E7EB; border-radius: 12px; background: #FFFFFF;">
        <div style="display:inline-block; background:#FEF2F2; color:#B91C1C; font-size:11px; font-weight:700; padding:4px 10px; border-radius:99px; text-transform:uppercase; margin-bottom:12px;">
          Onboarding / Portal Support Escalation
        </div>
        <h2 style="margin:0 0 12px 0; color:#0F172A;">${escapeHtml(subject)}</h2>
        <p style="font-size:14px; color:#334155; margin:0 0 16px 0;">
          <strong>From:</strong> ${escapeHtml(name || "Clinic User")} (${escapeHtml(email)})<br/>
          <strong>Source:</strong> ${escapeHtml(sourceApp)}<br/>
          <strong>Ticket ID:</strong> ${escapeHtml(ticket?.id || "N/A")}
        </p>
        <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:16px; margin-bottom:16px; font-size:14px; color:#0F172A; white-space:pre-wrap;">${escapeHtml(message)}</div>
        <p style="font-size:12px; font-weight:700; color:#64748B; text-transform:uppercase; margin:0 0 6px 0;">Non-PHI System Diagnostics</p>
        <pre style="background:#0F172A; color:#38BDF8; padding:12px; border-radius:8px; font-size:11px; overflow:auto;">${escapeHtml(JSON.stringify(combinedDiagnostics, null, 2))}</pre>
      </div>
    `;

    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey.trim()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Pyrexx AI Support <hello@pyrexxai.com>",
          to: ["support@pyrexxai.com"],
          reply_to: email,
          subject: `[Support] ${subject} (${email})`,
          html,
        }),
      });
    } catch (emailErr) {
      console.error("[Support Ticket Email Error]:", emailErr);
    }
  }

  return NextResponse.json({ success: true, ticketId: ticket?.id ?? null });
}