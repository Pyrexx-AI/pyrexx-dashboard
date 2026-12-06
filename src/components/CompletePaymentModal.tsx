"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, CreditCard, CheckCircle2, Loader2, AlertCircle, Sparkles } from "lucide-react";
import EmbeddedCheckout from "./onboarding/EmbeddedCheckout";

interface CompletePaymentModalProps {
  open: boolean;
  onClose: () => void;
  clinicId: string;
  clinicName?: string;
  onPaymentCompleted?: () => void;
}

export default function CompletePaymentModal({
  open,
  onClose,
  clinicId,
  clinicName,
  onPaymentCompleted,
}: CompletePaymentModalProps) {
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !clinicId || checkoutUrl) return;
    let cancelled = false;

    async function loadSession() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/billing/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clinicId }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not initialize checkout session");
        if (!cancelled) setCheckoutUrl(json.checkoutUrl);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load payment form");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSession();
    return () => {
      cancelled = true;
    };
  }, [open, clinicId, checkoutUrl]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Complete Payment to Activate AI Receptionist">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0"
            style={{ background: "rgba(10,5,20,0.65)", backdropFilter: "blur(6px)" }}
            onClick={onClose}
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 14 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 14 }}
            className="relative card w-full max-w-lg p-0 overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-6 py-4 flex items-center justify-between border-b" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: "var(--teal-surface)" }}>
                  <CreditCard size={16} style={{ color: "var(--teal)" }} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>
                    Complete Payment to Deploy {clinicName ? clinicName : "Your Agent"}
                  </h2>
                  <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Starts your 14-business-day custom voice &amp; EMR build immediately
                  </p>
                </div>
              </div>
              <button type="button" onClick={onClose} className="p-1.5 rounded-full cursor-pointer" style={{ color: "var(--text-muted)" }} aria-label="Close payment modal">
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto custom-scroll flex flex-col gap-4">
              <div className="rounded-xl p-3.5 flex flex-col gap-1.5 text-xs" style={{ background: "var(--teal-surface)", color: "var(--teal-text)" }}>
                <div className="flex items-center gap-1.5 font-bold">
                  <Sparkles size={13} aria-hidden="true" /> Included when you activate today:
                </div>
                <div className="flex items-center gap-1.5"><CheckCircle2 size={12} /> Dedicated HIPAA-compliant AI shadow number &amp; voice training</div>
                <div className="flex items-center gap-1.5"><CheckCircle2 size={12} /> Custom EMR/PMS integration live in 14 business days</div>
                <div className="flex items-center gap-1.5"><CheckCircle2 size={12} /> Free Patient Database Reactivation add-on included</div>
              </div>

              {loading && (
                <div className="py-12 flex flex-col items-center justify-center gap-2">
                  <Loader2 size={24} className="animate-spin" style={{ color: "var(--teal)" }} />
                  <p className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>Preparing secure checkout…</p>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-xs" style={{ background: "var(--error-surface)", color: "var(--error-text)" }} role="alert">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {checkoutUrl && !error && (
                <EmbeddedCheckout
                  checkoutUrl={checkoutUrl}
                  onClosed={() => {
                    onPaymentCompleted?.();
                    onClose();
                  }}
                  onError={(msg) => setError(msg)}
                />
              )}
            </div>

            <div className="px-6 py-3 border-t flex items-center justify-between text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
              <span>Want to keep exploring the dashboard first?</span>
              <button type="button" onClick={onClose} className="font-semibold cursor-pointer hover:underline" style={{ color: "var(--text-secondary)" }}>
                Preview Dashboard &rarr;
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}