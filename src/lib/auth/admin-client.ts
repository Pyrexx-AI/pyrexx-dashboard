/**
 * Admin Whitelist — Client-Safe
 * ───────────────────────────────────────────────────────────────
 * STRICT LEAST-PRIVILEGE ENFORCEMENT:
 * Never grant blanket `@pyrexxai.com` domain admin access, as CRM
 * sales reps and non-engineering staff must remain isolated from
 * tenant billing, Retell agents, and encrypted clinic credentials.
 */

export const HARDCODED_ADMIN_EMAILS = [
  "admin@pyrexxai.com",
  "clifford@pyrexxai.com",
  "hello@pyrexxai.com",
];

export function isWhitelistedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.toLowerCase().trim();

  if (HARDCODED_ADMIN_EMAILS.includes(normalized)) return true;

  const envAdmin = process.env.ADMIN_EMAIL?.toLowerCase().trim();
  if (envAdmin && envAdmin === normalized) return true;

  const envAdmins = process.env.ADMIN_EMAILS?.toLowerCase()
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (envAdmins && envAdmins.includes(normalized)) return true;

  return false;
}