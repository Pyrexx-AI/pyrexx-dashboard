/**
 * Retell AI — Webhook Signature Verification
 * ───────────────────────────────────────────────────────────────
 * Uses the top-level `verify` export from `retell-sdk@5.x`, which
 * validates Retell's `v=<timestamp>,d=<hex>` signature header.
 */

import { verify } from "retell-sdk";

export async function verifyRetellSignature(
  rawBody: string,
  signatureHeader: string | null,
  apiKey: string | undefined
): Promise<boolean> {
  if (!rawBody || !signatureHeader || !apiKey) {
    return false;
  }

  try {
    return await verify(rawBody, apiKey, signatureHeader);
  } catch {
    return false;
  }
}