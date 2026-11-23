/**
 * Retell AI — Direct Call History Proxy (v3)
 * ───────────────────────────────────────────────────────────────
 * Reads call records directly from Retell AI's HIPAA-BAA-covered
 * `POST /v3/list-calls` endpoint filtered strictly by `clinic.agent_id`.
 *
 * Keeping patient names, transcripts, and appointment timestamps out
 * of Supabase avoids storing ePHI in a non-BAA database tier while
 * preserving real-time dashboard metrics, summaries, and CSV exports.
 */

import { mapRetellCallToRecord } from "./mapper";
import type { CallRecord, RetellCall } from "./types";

const RETELL_API_BASE = (
  process.env.RETELL_API_BASE_URL || "https://api.retellai.com"
).replace(/\/$/, "");

interface RetellListCallsResponse {
  items?: RetellCall[];
  calls?: RetellCall[];
  has_more?: boolean;
  pagination_key?: string;
}

/**
 * Fetches calls strictly scoped to a single `agentId` within [sinceISO, untilISO).
 * Short-circuits immediately if `agentId` is absent so cross-tenant reads cannot happen.
 */
export async function fetchClinicCallsFromRetell(
  agentId: string | null | undefined,
  options: {
    sinceISO?: string;
    untilISO?: string;
    limit?: number;
    maxPages?: number;
  } = {}
): Promise<CallRecord[]> {
  const apiKey = process.env.RETELL_API_KEY;
  if (!agentId || !apiKey) {
    return [];
  }

  const sinceMs = options.sinceISO ? new Date(options.sinceISO).getTime() : 0;
  const untilMs = options.untilISO ? new Date(options.untilISO).getTime() : Number.POSITIVE_INFINITY;
  const maxRecords = options.limit ?? 500;
  const maxPages = options.maxPages ?? 5;

  const collected: RetellCall[] = [];
  let paginationKey: string | undefined;

  for (let page = 0; page < maxPages; page++) {
    const body: Record<string, unknown> = {
      filter_criteria: {
        agent: [{ agent_id: agentId }],
      },
      sort_order: "descending",
      limit: Math.min(100, maxRecords - collected.length),
    };
    if (paginationKey) {
      body.pagination_key = paginationKey;
    }

    const res = await fetch(`${RETELL_API_BASE}/v3/list-calls`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      console.error(`[Retell Proxy] /v3/list-calls returned HTTP ${res.status} for agent ${agentId}`);
      break;
    }

    const json = (await res.json()) as RetellListCallsResponse | RetellCall[];
    const items = Array.isArray(json) ? json : (json.items ?? json.calls ?? []);
    if (items.length === 0) break;

    let passedLowerBound = false;
    for (const call of items) {
      if (call.agent_id && call.agent_id !== agentId) continue;

      const ts = call.start_timestamp ?? 0;
      if (sinceMs > 0 && ts > 0 && ts < sinceMs) {
        passedLowerBound = true;
        continue;
      }
      if (ts >= untilMs) continue;

      collected.push(call);
      if (collected.length >= maxRecords) break;
    }

    if (passedLowerBound || collected.length >= maxRecords) break;
    if (Array.isArray(json) || !json.has_more || !json.pagination_key) break;
    paginationKey = json.pagination_key;
  }

  return collected.map((call) =>
    mapRetellCallToRecord(call.call_analysis ? "call_analyzed" : "call_ended", call)
  );
}