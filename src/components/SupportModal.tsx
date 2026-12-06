"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, LifeBuoy, CheckCircle2, Loader2, AlertCircle } from "lucide-react";

interface SupportModalProps {
  open: boolean;
  onClose: () => void;
  sourceApp: string;
  clinicId?: string | null;
  defaultEmail?: string;
  defaultName?: string;
  diagnostics?: Record<string, unknown>;
}

const inputStyle = {
  background: "var(--bg-sunken)",
  border: "1px solid var(--border-subtle)",
  color: "var(--text-primary)",
} as const;

function SupportModalContent({
  onClose,
  sourceApp,
  clinicId,
  defaultEmail = "",
  defaultName = "",
  diagnostics = {},
}: Omit<SupportModalProps, "open">) {
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState("Onboarding / Setup Help");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTicketId, setSentTicketId] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/support/ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceApp,
          clinicId: clinicId || null,
          name,
          email,
          subject,
          message,
          diagnostics,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not send support request.");
      setSentTicketId(json.ticketId || "LOGGED");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error sending ticket.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Contact Pyrexx AI Support"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="absolute inset-0"
        style={{ background: "rgba(10,5,20,0.6)", backdropFilter: "blur(6px)" }}
        onClick={onClose}
      />
      <motion.div
        initial={{ scale: 0.95, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.95, opacity: 0, y: 12 }}
        className="relative card w-full max-w-md p-0 overflow-hidden"
      >
        <div
          className="px-5 py-4 flex items-center justify-between border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: "var(--teal-surface)" }}
            >
              <LifeBuoy size={16} style={{ color: "var(--teal)" }} aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                Contact Pyrexx AI Support
              </h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Escalates directly to support@pyrexxai.com
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close support modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5">
          {sentTicketId ? (
            <div className="flex flex-col items-center text-center gap-3 py-4">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{ background: "var(--success-surface)" }}
              >
                <CheckCircle2 size={24} style={{ color: "var(--success-text)" }} aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
                  Support Request Dispatched
                </h3>
                <p
                  className="text-xs mt-1 leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Our engineering team has received your ticket and diagnostic context. We will reply to{" "}
                  <strong>{email}</strong> shortly.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ background: "var(--teal)", color: "#fff" }}
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    className="block text-xs font-semibold mb-1"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Dr. Sarah Jenkins"
                    className="w-full px-3 py-2 rounded-xl text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label
                    className="block text-xs font-semibold mb-1"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Work Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@clinic.com"
                    className="w-full px-3 py-2 rounded-xl text-sm outline-none"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div>
                <label
                  className="block text-xs font-semibold mb-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Topic
                </label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl text-sm outline-none cursor-pointer"
                  style={inputStyle}
                >
                  <option value="Onboarding / Setup Help">Stuck in Onboarding / Setup</option>
                  <option value="Billing / Payment Question">Billing or Payment Issue</option>
                  <option value="EMR / Calendar Integration">EMR / PMS Integration Question</option>
                  <option value="Voice Agent Calibration">Voice Agent / Call Routing Issue</option>
                </select>
              </div>

              <div>
                <label
                  className="block text-xs font-semibold mb-1"
                  style={{ color: "var(--text-secondary)" }}
                >
                  How can we help? *
                </label>
                <textarea
                  required
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe where you got stuck..."
                  className="w-full px-3 py-2 rounded-xl text-sm outline-none resize-none"
                  style={inputStyle}
                />
              </div>

              <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                Please do not include patient names, DOBs, or medical information (PHI).
              </p>

              {error && (
                <div
                  className="flex items-start gap-2 px-3 py-2 rounded-xl text-xs"
                  style={{ background: "var(--error-surface)", color: "var(--error-text)" }}
                  role="alert"
                >
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div
                className="flex justify-end gap-2 pt-2 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-60"
                  style={{ background: "var(--teal)", color: "#fff" }}
                >
                  {submitting && <Loader2 size={12} className="animate-spin" />}
                  {submitting ? "Sending…" : "Send to Support"}
                </button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export default function SupportModal({
  open,
  onClose,
  sourceApp,
  clinicId,
  defaultEmail = "",
  defaultName = "",
  diagnostics = {},
}: SupportModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <SupportModalContent
          key={`${defaultEmail}:${defaultName}:${sourceApp}`}
          onClose={onClose}
          sourceApp={sourceApp}
          clinicId={clinicId}
          defaultEmail={defaultEmail}
          defaultName={defaultName}
          diagnostics={diagnostics}
        />
      )}
    </AnimatePresence>
  );
}