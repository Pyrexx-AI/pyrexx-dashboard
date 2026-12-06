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

const CACHE_TTL_MS = 15_000;
const callCache = new Map<string, { expiresAt: number; records: CallRecord[] }>();
const inFlight = new Map<string, Promise<CallRecord[]>>();

export function invalidateAgentCallCache(agentId: string | null | undefined) {
  if (!agentId) return;
  for (const key of callCache.keys()) {
    if (key.startsWith(`${agentId}:`)) {
      callCache.delete(key);
    }
  }
}

export async function fetchClinicCallsFromRetell(
  agentId: string | null | undefined,
  options: {
    sinceISO?: string;
    untilISO?: string;
    limit?: number;
    maxPages?: number;
    bypassCache?: boolean;
  } = {}
): Promise<CallRecord[]> {
  const apiKey = process.env.RETELL_API_KEY;
  if (!agentId || !apiKey) {
    return [];
  }

  const limit = options.limit ?? 500;
  const maxPages = options.maxPages ?? 5;
  const cacheKey = `${agentId}:${options.sinceISO || ""}:${limit}:${maxPages}`;

  if (!options.bypassCache) {
    const hit = callCache.get(cacheKey);
    if (hit && Date.now() < hit.expiresAt) {
      return hit.records;
    }
    const pending = inFlight.get(cacheKey);
    if (pending) return pending;
  }

  const job = (async (): Promise<CallRecord[]> => {
    const sinceMs = options.sinceISO ? new Date(options.sinceISO).getTime() : 0;
    const untilMs = options.untilISO ? new Date(options.untilISO).getTime() : Number.POSITIVE_INFINITY;

    const collected: RetellCall[] = [];
    let paginationKey: string | undefined;

    for (let page = 0; page < maxPages; page++) {
      const body: Record<string, unknown> = {
        filter_criteria: {
          agent: [{ agent_id: agentId }],
        },
        sort_order: "descending",
        limit: Math.min(100, limit - collected.length),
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
        if (collected.length >= limit) break;
      }

      if (passedLowerBound || collected.length >= limit) break;
      if (Array.isArray(json) || !json.has_more || !json.pagination_key) break;
      paginationKey = json.pagination_key;
    }

    const mapped = collected.map((call) =>
      mapRetellCallToRecord(call.call_analysis ? "call_analyzed" : "call_ended", call)
    );

    callCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, records: mapped });
    return mapped;
  })();

  inFlight.set(cacheKey, job);
  try {
    return await job;
  } finally {
    inFlight.delete(cacheKey);
  }
}