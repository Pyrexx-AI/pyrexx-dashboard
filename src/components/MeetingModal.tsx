"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Clock, User, Phone, MessageSquare, Volume2, Loader2 } from "lucide-react";

export interface Meeting {
  id: number | string;
  name: string;
  type: string;
  time: string;
  status: string;
  transcriptPreview?: string;
  bookedAt?: string;
}

interface CallDetailPayload {
  recordingUrl: string | null;
  transcript: string | null;
  turns: { role: "agent" | "user"; content: string }[];
  summary: string | null;
}

interface MeetingModalProps {
  isOpen: boolean;
  onClose: () => void;
  meeting: Meeting | null;
  clinicId?: string;
}

function statusStyle(status: string) {
  switch (status) {
    case "Completed":
      return { bg: "var(--success-surface)", color: "var(--success-text)" };
    case "Scheduled":
      return { bg: "var(--purple-surface)", color: "var(--purple-text)" };
    case "Confirmed":
      return { bg: "var(--teal-surface)", color: "var(--teal-text)" };
    default:
      return { bg: "var(--warning-surface)", color: "var(--warning-text)" };
  }
}

const fields = [
  { icon: User, labelKey: "Patient", valueKey: "name" as const },
  { icon: Phone, labelKey: "Service", valueKey: "type" as const },
  { icon: Clock, labelKey: "Time", valueKey: "time" as const },
];

export default function MeetingModal({ isOpen, onClose, meeting, clinicId }: MeetingModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const [detail, setDetail] = useState<CallDetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    if (!isOpen || !meeting || !clinicId || typeof meeting.id !== "string") {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    fetch(`/api/dashboard/calls/${encodeURIComponent(meeting.id)}?clinicId=${encodeURIComponent(clinicId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json: CallDetailPayload | null) => {
        if (!cancelled && json) setDetail(json);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, meeting, clinicId]);

  useEffect(() => {
    if (isOpen) {
      const t = setTimeout(() => closeRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;

      const panel = panelRef.current;
      if (!panel) return;
      const nodes = panel.querySelectorAll<HTMLElement>(
        'button,[href],[tabindex]:not([tabindex="-1"])'
      );
      if (nodes.length === 0) return;

      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!meeting) return null;
  const titleId = `meeting-modal-${meeting.id}`;
  const { bg: statusBg, color: statusColor } = statusStyle(meeting.status);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
        >
          <motion.div
            className="absolute inset-0"
            style={{ background: "rgba(10,5,20,0.60)", backdropFilter: "blur(8px)" }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            className="relative w-full sm:max-w-md flex flex-col"
            style={{
              background: "var(--bg-card)",
              borderRadius: "1.5rem",
              border: "1px solid var(--border-subtle)",
              boxShadow: "var(--shadow-xl)",
            }}
            initial={{ scale: 0.94, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 16 }}
            transition={{ type: "spring", stiffness: 360, damping: 26 }}
          >
            <div
              className="flex items-center justify-between px-5 py-4"
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <div>
                <h2 id={titleId} className="text-base font-bold" style={{ color: "var(--text-primary)" }}>
                  Call Record &amp; Audio
                </h2>
                <span className="badge mt-1 text-[10px]" style={{ background: statusBg, color: statusColor }}>
                  {meeting.status}
                </span>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label="Close call details"
                className="flex items-center justify-center w-8 h-8 rounded-full cursor-pointer transition-colors"
                style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)" }}
              >
                <X size={15} aria-hidden="true" />
              </button>
            </div>

            <div className="px-5 py-4 space-y-4 overflow-y-auto custom-scroll" style={{ maxHeight: "65vh" }}>
              <dl className="space-y-3">
                {fields.map(({ icon: Icon, labelKey, valueKey }) => (
                  <div key={labelKey} className="flex items-start gap-3">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: "var(--teal-surface)" }}
                    >
                      <Icon size={14} style={{ color: "var(--teal)" }} aria-hidden="true" />
                    </div>
                    <div>
                      <dt
                        className="text-[10px] font-bold uppercase tracking-wider mb-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {labelKey}
                      </dt>
                      <dd className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                        {meeting[valueKey]}
                      </dd>
                    </div>
                  </div>
                ))}
              </dl>

              {loadingDetail && (
                <div className="flex items-center gap-2 text-xs py-2" style={{ color: "var(--text-muted)" }}>
                  <Loader2 size={14} className="animate-spin" /> Loading encrypted call recording &amp; full transcript…
                </div>
              )}

              {detail?.recordingUrl && (
                <div
                  className="rounded-2xl p-3 flex flex-col gap-2"
                  style={{ background: "var(--bg-sunken)", border: "1px solid var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--teal-text)" }}>
                    <Volume2 size={12} aria-hidden="true" /> Call Audio Playback
                  </div>
                  <audio controls preload="none" src={detail.recordingUrl} className="w-full h-9" />
                </div>
              )}

              {detail?.turns && detail.turns.length > 0 ? (
                <div
                  className="rounded-2xl p-3.5 space-y-2.5"
                  style={{ background: "var(--bg-sunken)", border: "1px solid var(--border-subtle)" }}
                >
                  <div className="flex items-center gap-2">
                    <MessageSquare size={12} style={{ color: "var(--teal)" }} aria-hidden="true" />
                    <h4 className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--teal-text)" }}>
                      Full Call Transcript
                    </h4>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto custom-scroll pr-1">
                    {detail.turns.map((t, i) => (
                      <div key={i} className="text-xs leading-relaxed">
                        <span
                          className="font-bold mr-1"
                          style={{ color: t.role === "agent" ? "var(--teal-text)" : "var(--purple-text)" }}
                        >
                          {t.role === "agent" ? "AI:" : "Caller:"}
                        </span>
                        <span style={{ color: "var(--text-secondary)" }}>{t.content}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                (detail?.summary || meeting.transcriptPreview) && (
                  <div
                    className="rounded-2xl p-4"
                    style={{ background: "var(--bg-sunken)", border: "1px solid var(--border-subtle)" }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <MessageSquare size={12} style={{ color: "var(--teal)" }} aria-hidden="true" />
                      <h4 className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--teal-text)" }}>
                        AI Summary
                      </h4>
                    </div>
                    <p className="text-xs italic leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                      &quot;{detail?.summary || meeting.transcriptPreview}&quot;
                    </p>
                  </div>
                )
              )}
            </div>

            <div className="px-5 pb-5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl cursor-pointer font-semibold text-sm transition-colors"
                style={{ background: "var(--teal-surface)", color: "var(--teal-text)" }}
              >
                Close
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}