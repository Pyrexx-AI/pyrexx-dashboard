/**
 * Retell AI — Webhook Signature Verification
 * ───────────────────────────────────────────────────────────────
 * Implements Retell's official standalone HMAC-SHA256 verification
 * protocol over the raw request body without relying on SDK subpath
 * exports that break static ESM bundling in Turbopack.
 *
 * Header format: X-Retell-Signature: v=<unix_ms_timestamp>,d=<hex_digest>
 * Signed message: rawBody + timestamp
 * Replay window: 5 minutes (300,000 ms)
 */

import crypto from "crypto";

const REPLAY_WINDOW_MS = 5 * 60 * 1000;

export async function verifyRetellSignature(
  rawBody: string,
  signatureHeader: string | null,
  apiKey: string | undefined
): Promise<boolean> {
  if (!rawBody || !signatureHeader || !apiKey) {
    return false;
  }

  try {
    const match = /^v=(\d+),d=([0-9a-f]+)$/i.exec(signatureHeader.trim());
    if (!match) {
      return false;
    }

    const [, timestampStr, receivedHex] = match;
    const timestampMs = Number(timestampStr);
    if (!Number.isFinite(timestampMs)) {
      return false;
    }

    if (Math.abs(Date.now() - timestampMs) > REPLAY_WINDOW_MS) {
      return false;
    }

    const expectedHex = crypto
      .createHmac("sha256", apiKey)
      .update(rawBody + timestampStr, "utf8")
      .digest("hex");

    const a = Buffer.from(expectedHex, "utf8");
    const b = Buffer.from(receivedHex.toLowerCase(), "utf8");
    if (a.length !== b.length) {
      return false;
    }

    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}