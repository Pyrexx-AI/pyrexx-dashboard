/**
 * Retell AI — Webhook Signature Verification
 * ───────────────────────────────────────────────────────────────
 * Uses the official `retell-sdk` verifier (`Retell.verify`), which
 * validates Retell's `v=<timestamp>,d=<hex>` signature format.
 *
 * NOTE: `Retell.verify(...)` returns a Promise<boolean>; callers
 * MUST `await` this function.
 */

import Retell from "retell-sdk";

export async function verifyRetellSignature(
  rawBody: string,
  signatureHeader: string | null,
  apiKey: string | undefined
): Promise<boolean> {
  if (!rawBody || !signatureHeader || !apiKey) {
    return false;
  }

  try {
    return await Retell.verify(rawBody, apiKey, signatureHeader);
  } catch {
    return false;
  }
}