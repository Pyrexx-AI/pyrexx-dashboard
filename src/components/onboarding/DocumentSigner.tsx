"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { CheckCircle2, FileText, ChevronDown, AlertTriangle, Loader2 } from "lucide-react";
import { getLegalDocuments, type LegalDocument } from "@/lib/legal-docs";

interface DocumentSignerProps {
  signerName: string;
  onSignerNameChange: (name: string) => void;
  allSigned: boolean;
  onAllSignedChange: (signed: boolean) => void;
  onDocumentsLoaded: (docs: LegalDocument[]) => void;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarkdown(md: string): string {
  return md
    .split("\n")
    .map((rawLine) => {
      const trimmed = escapeHtml(rawLine.trim());
      if (trimmed.startsWith("# "))
        return `<h2 class="text-base font-bold mb-2 text-teal-600 dark:text-teal-400">${trimmed.slice(2)}</h2>`;
      if (trimmed.startsWith("## "))
        return `<h3 class="text-sm font-bold mt-3 mb-1 text-gray-900 dark:text-white">${trimmed.slice(3)}</h3>`;
      if (trimmed.startsWith("### "))
        return `<h4 class="text-xs font-bold mt-2 mb-1 text-gray-800 dark:text-gray-200">${trimmed.slice(4)}</h4>`;
      if (trimmed.startsWith("- ") || trimmed.startsWith("* "))
        return `<li class="text-xs leading-relaxed ml-4 list-disc mb-1">${trimmed.slice(2)}</li>`;
      if (trimmed === "---" || trimmed === "***")
        return `<hr class="my-3 border-gray-200 dark:border-gray-800"/>`;
      if (trimmed === "") return "<br/>";

      const bolded = trimmed.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      return `<p class="text-xs leading-relaxed mb-2">${bolded}</p>`;
    })
    .join("");
}

function DocumentCard({ doc, onAcknowledged }: { doc: LegalDocument; onAcknowledged: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [reachedBottom, setReachedBottom] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const acknowledge = useCallback(() => {
    if (!reachedBottom) {
      setReachedBottom(true);
      onAcknowledged();
    }
  }, [reachedBottom, onAcknowledged]);

  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 16) {
      acknowledge();
    }
  }, [acknowledge]);

  useEffect(() => {
    if (!expanded || reachedBottom) return;
    const el = scrollRef.current;
    if (el && el.scrollHeight <= el.clientHeight + 8) {
      acknowledge();
    }
  }, [expanded, reachedBottom, acknowledge]);

  return (
    <div className="rounded-2xl overflow-hidden" style={{ border: "1px solid var(--border-subtle)" }}>
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="w-full flex items-center justify-between gap-3 px-4 py-3 cursor-pointer"
        style={{ background: "var(--bg-sunken)" }}
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-7 h-7 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors"
            style={{
              background: reachedBottom ? "var(--success-surface)" : "var(--bg-card)",
              border: reachedBottom ? "none" : "1px solid var(--border-subtle)",
            }}
            aria-hidden="true"
          >
            {reachedBottom ? (
              <CheckCircle2 size={14} style={{ color: "var(--success-text)" }} />
            ) : (
              <FileText size={14} style={{ color: "var(--text-muted)" }} />
            )}
          </span>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
              {doc.title}
            </span>
            <span
              className="text-[10px] px-1.5 py-0.5 rounded font-mono"
              style={{ background: "var(--bg-card)", color: "var(--text-muted)" }}
            >
              {doc.version}
            </span>
          </div>
        </div>
        <ChevronDown
          size={15}
          style={{
            color: "var(--text-muted)",
            transform: expanded ? "rotate(180deg)" : "none",
            transition: "transform 0.2s",
          }}
          aria-hidden="true"
        />
      </button>

      {expanded && (
        <div style={{ background: "var(--bg-card)" }}>
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="px-4 py-3 overflow-y-auto custom-scroll"
            style={{ maxHeight: 220 }}
            dangerouslySetInnerHTML={{ __html: renderMarkdown(doc.content) }}
          />
          {!reachedBottom && (
            <div className="px-4 py-2 border-t flex items-center justify-between gap-2" style={{ borderColor: "var(--border-subtle)" }}>
              <span className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                Scroll to the bottom to confirm review
              </span>
              <button
                type="button"
                onClick={acknowledge}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg cursor-pointer"
                style={{ background: "var(--teal-surface)", color: "var(--teal-text)" }}
              >
                Mark as Reviewed
              </button>
            </div>
          )}
        </div>
      )}

      {!expanded && !reachedBottom && (
        <p className="text-[10px] px-4 py-2" style={{ color: "var(--text-muted)", background: "var(--bg-card)" }}>
          Tap to open and review this agreement before signing.
        </p>
      )}
    </div>
  );
}

export default function DocumentSigner({
  signerName,
  onSignerNameChange,
  allSigned,
  onAllSignedChange,
  onDocumentsLoaded,
}: DocumentSignerProps) {
  const [documents, setDocuments] = useState<LegalDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [readSet, setReadSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    async function loadDocs() {
      setLoadingDocs(true);
      const docs = await getLegalDocuments();
      setDocuments(docs);
      onDocumentsLoaded(docs);
      setLoadingDocs(false);
    }
    loadDocs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const markRead = (type: string) => {
    setReadSet((prev) => {
      const next = new Set(prev).add(type);
      const allRead = next.size === documents.length;
      onAllSignedChange(allRead && signerName.trim().length > 1);
      return next;
    });
  };

  function handleNameChange(name: string) {
    onSignerNameChange(name);
    const allRead = readSet.size === documents.length;
    onAllSignedChange(allRead && name.trim().length > 1);
  }

  if (loadingDocs) {
    return (
      <div className="py-8 flex flex-col items-center justify-center gap-2">
        <Loader2 size={20} className="animate-spin" style={{ color: "var(--teal)" }} />
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>Loading active agreements...</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-[11px]"
        style={{ background: "var(--warning-surface)", color: "var(--warning-text)" }}
      >
        <AlertTriangle size={13} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
        <span>Open and review each agreement below before entering your electronic signature.</span>
      </div>

      {documents.map((doc) => (
        <DocumentCard key={doc.type} doc={doc} onAcknowledged={() => markRead(doc.type)} />
      ))}

      <div className="pt-1">
        <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>
          Type your full legal name to sign
        </label>
        <input
          type="text"
          value={signerName}
          onChange={(e) => handleNameChange(e.target.value)}
          placeholder="Jane A. Doe"
          className="w-full px-3 py-2.5 rounded-xl text-sm outline-none transition-colors"
          style={{
            background: "var(--bg-sunken)",
            border: "1px solid var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <p className="text-[10px] mt-1.5" style={{ color: "var(--text-muted)" }}>
          By typing your name above, you are electronically signing all {documents.length} agreements reviewed above as of today.
        </p>
      </div>

      {allSigned && (
        <div
          className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold"
          style={{ background: "var(--success-surface)", color: "var(--success-text)" }}
        >
          <CheckCircle2 size={13} aria-hidden="true" /> All documents reviewed and signed
        </div>
      )}
    </div>
  );
}