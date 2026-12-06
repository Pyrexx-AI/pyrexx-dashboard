"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertCircle } from "lucide-react";
import LogoMark from "@/components/LogoMark";
import SupportModal from "@/components/SupportModal";
import AccountStep from "@/components/onboarding/AccountStep";

export default function FinishClient() {
  const params = useSearchParams();
  const clinicId = params.get("clinicId");
  const [supportOpen, setSupportOpen] = useState(false);

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8" style={{ background: "var(--bg-base)" }}>
      <div className="w-full max-w-md flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2.5">
          <LogoMark size={44} />
          <div className="text-center">
            <h1 className="text-lg font-extrabold" style={{ color: "var(--text-primary)" }}>
              <span style={{ color: "var(--teal)" }}>Pyrexx</span> AI
            </h1>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>One last step</p>
          </div>
        </div>

        <div className="card p-6 md:p-7">
          {clinicId ? (
            <AccountStep clinicId={clinicId} />
          ) : (
            <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-xs" style={{ background: "var(--error-surface)", color: "var(--error-text)" }} role="alert">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Missing setup link. If you just completed payment, check the confirmation email,
                or contact support to finish setting up your account.
              </span>
            </div>
          )}

          <div className="mt-5 pt-3 border-t text-center text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            Issue with onboarding?{" "}
            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              className="font-semibold underline cursor-pointer"
              style={{ color: "var(--teal-text)" }}
            >
              Contact Support
            </button>
          </div>
        </div>
      </div>

      <SupportModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        sourceApp="app.pyrexxai.com/signup/finish"
        clinicId={clinicId}
        diagnostics={{ wizardStep: "AccountFinish" }}
      />
    </div>
  );
}