"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import {
  Building2, Globe, Phone, PhoneForwarded, Mail, Database,
  Bot, ArrowRight, ArrowLeft, AlertCircle, Loader2, Gift,
} from "lucide-react";
import LogoMark from "@/components/LogoMark";
import SupportModal from "@/components/SupportModal";
import PlanSelector from "./PlanSelector";
import DocumentSigner from "./DocumentSigner";
import EmbeddedCheckout from "./EmbeddedCheckout";
import AccountStep from "./AccountStep";
import type { CrmProvider, PlanTier } from "@/types/database";
import type { LegalDocument } from "@/lib/legal-docs";

const STEPS = ["Clinic", "Contact", "CRM", "Plan", "Receptionist", "Documents", "Payment", "Account"] as const;
type Step = number;

const CRM_OPTIONS: { value: CrmProvider; label: string }[] = [
  { value: "jane",                label: "Jane App" },
  { value: "boulevard",           label: "Boulevard" },
  { value: "mindbody",            label: "Mindbody" },
  { value: "open_dental",         label: "Open Dental" },
  { value: "dentrix",             label: "Dentrix" },
  { value: "eaglesoft",           label: "Eaglesoft" },
  { value: "simplepractice",      label: "SimplePractice" },
  { value: "therapynotes",        label: "TherapyNotes" },
  { value: "chirotouch",          label: "ChiroTouch" },
  { value: "modmed",              label: "ModMed" },
  { value: "drchrono",            label: "DrChrono" },
  { value: "athenahealth",        label: "AthenaHealth" },
  { value: "eclinicalworks",      label: "eClinicalWorks" },
  { value: "cliniko",             label: "Cliniko" },
  { value: "vagaro",              label: "Vagaro" },
  { value: "acuity",              label: "Acuity Scheduling" },
  { value: "square_appointments", label: "Square Appointments" },
  { value: "hubspot",             label: "HubSpot" },
  { value: "other",               label: "Other (Custom Integration)" },
  { value: "none",                label: "I don't use one yet" },
];

interface FormState {
  clinicName: string;
  website: string;
  phoneNumber: string;
  escalationPhoneNumber: string;
  contactEmail: string;
  crmProvider: CrmProvider | "";
  crmOtherName: string;
  planTier: PlanTier | "";
  receptionistName: string;
  signerName: string;
}

const slideVariants: Variants = {
  enter: { opacity: 0, x: 24 },
  center: { opacity: 1, x: 0, transition: { duration: 0.3, ease: "easeOut" } },
  exit: { opacity: 0, x: -24, transition: { duration: 0.2, ease: "easeIn" } },
};

function Field({
  label,
  icon: Icon,
  children,
  hint,
}: {
  label: string;
  icon: React.ElementType;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>
        {label}
      </label>
      <div className="relative">
        <Icon size={15} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
        {children}
      </div>
      {hint && <p className="text-[11px] mt-1" style={{ color: "var(--text-muted)" }}>{hint}</p>}
    </div>
  );
}

const inputClass = "w-full pl-9 pr-3 py-2.5 rounded-xl text-sm outline-none transition-colors";
const inputStyle = { background: "var(--bg-sunken)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)" } as const;

export default function OnboardingWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const preselectedPlanParam = searchParams.get("plan");
  const initialPlan: PlanTier | "" =
    preselectedPlanParam === "overflow" || preselectedPlanParam === "full_time"
      ? preselectedPlanParam
      : "";

  const referralCode = searchParams.get("ref")?.trim().toUpperCase() || "";

  const [step, setStep] = useState<Step>(0);
  const [error, setError] = useState<string | null>(null);
  const [supportOpen, setSupportOpen] = useState(false);

  const [checkingEmail, setCheckingEmail] = useState(false);
  const [creatingClinic, setCreatingClinic] = useState(false);
  const [loadingCheckout, setLoadingCheckout] = useState(false);

  const [paymentPending, setPaymentPending] = useState(false);
  const [resumableClinicId, setResumableClinicId] = useState<string | null>(null);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);

  const [form, setForm] = useState<FormState>({
    clinicName: "", website: "", phoneNumber: "", escalationPhoneNumber: "", contactEmail: "",
    crmProvider: "", crmOtherName: "", planTier: initialPlan, receptionistName: "", signerName: "",
  });
  const [docsSigned, setDocsSigned] = useState(false);
  const [legalDocuments, setLegalDocuments] = useState<LegalDocument[]>([]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  function stepValid(): boolean {
    switch (step) {
      case 0: return form.clinicName.trim().length > 0;
      case 1: return form.phoneNumber.trim().length > 0 && form.contactEmail.trim().length > 0;
      case 2: return form.crmProvider !== "" && (form.crmProvider !== "other" || form.crmOtherName.trim().length > 0);
      case 3: return form.planTier !== "";
      case 4: return form.receptionistName.trim().length > 0;
      case 5: return docsSigned;
      case 6: return true;
      default: return false;
    }
  }

  function back() {
    setError(null);
    setStep((s) => Math.max(s - 1, 0) as Step);
  }

  async function next() {
    if (!stepValid()) return;
    setError(null);

    if (step === 1) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(form.contactEmail.trim())) {
        setError("Please enter a valid email address.");
        return;
      }

      const mainDigits = form.phoneNumber.replace(/\D/g, "").slice(-10);
      const escDigits = form.escalationPhoneNumber.replace(/\D/g, "").slice(-10);
      if (form.escalationPhoneNumber.trim() && escDigits && escDigits === mainDigits) {
        setError("Staff escalation number must be different from your clinic's main phone line.");
        return;
      }

      setCheckingEmail(true);
      try {
        const res = await fetch("/api/onboarding/check-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: form.contactEmail }),
        });
        const json = await res.json();
        setCheckingEmail(false);

        if (json.exists) {
          router.push(`/login?email=${encodeURIComponent(form.contactEmail.trim().toLowerCase())}&reason=exists`);
          return;
        }

        if (json.resumableClinicId) {
          setResumableClinicId(json.resumableClinicId);
        }
      } catch (err) {
        console.warn("Email pre-check network error, continuing:", err);
        setCheckingEmail(false);
      }

      setStep(2);
      return;
    }

    if (step === 5) {
      setCreatingClinic(true);
      try {
        const res = await fetch("/api/onboarding/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resumableClinicId,
            referralCode: referralCode || null,
            clinicName: form.clinicName,
            website: form.website || null,
            phoneNumber: form.phoneNumber,
            escalationPhoneNumber: form.escalationPhoneNumber || null,
            contactEmail: form.contactEmail,
            crmProvider: form.crmProvider,
            crmOtherName: form.crmProvider === "other" ? form.crmOtherName : null,
            receptionistName: form.receptionistName,
            planTier: form.planTier,
            signedDocuments: legalDocuments.map((doc) => ({
              documentType: doc.type,
              documentVersion: doc.version,
              signerName: form.signerName,
            })),
          }),
        });
        const json = await res.json();

        if (!res.ok) {
          if (res.status === 409 || json.error?.toLowerCase().includes("already exists")) {
            router.push(`/login?email=${encodeURIComponent(form.contactEmail.trim().toLowerCase())}&reason=exists`);
            return;
          }
          setError(json.error || "Could not save your information. Please try again.");
          setCreatingClinic(false);
          return;
        }

        setClinicId(json.clinicId);
        setResumableClinicId(json.clinicId);
        setCreatingClinic(false);
        setStep(6);

        setLoadingCheckout(true);
        const checkoutRes = await fetch("/api/onboarding/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clinicId: json.clinicId }),
        });
        const checkoutJson = await checkoutRes.json();
        setLoadingCheckout(false);

        if (!checkoutRes.ok) {
          setPaymentPending(true);
          setError("Billing service notice: You can set up your account password now and activate billing in your dashboard.");
          return;
        }
        setCheckoutUrl(checkoutJson.checkoutUrl);
      } catch {
        setError("Network error — please check your connection and try again.");
        setCreatingClinic(false);
        setLoadingCheckout(false);
      }
      return;
    }

    setStep((s) => Math.min(s + 1, STEPS.length - 1) as Step);
  }

  function handlePaymentBypass() {
    setPaymentPending(true);
    setStep(7);
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-8" style={{ background: "var(--bg-base)" }}>
      <div className="w-full max-w-md flex flex-col gap-5">
        <div className="flex flex-col items-center gap-2.5">
          <LogoMark size={44} />
          <div className="text-center">
            <h1 className="text-lg font-extrabold" style={{ color: "var(--text-primary)" }}>
              <span style={{ color: "var(--teal)" }}>Pyrexx</span> AI
            </h1>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Let&apos;s get your AI Receptionist set up
            </p>
          </div>
        </div>

        {referralCode && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold" style={{ background: "var(--teal-surface)", color: "var(--teal-text)" }}>
            <Gift size={14} className="flex-shrink-0" />
            <span>Referral Code Applied: {referralCode} ($500 setup credit upon activation)</span>
          </div>
        )}

        <div className="flex items-center gap-1" role="group" aria-label="Onboarding progress">
          {STEPS.map((label, i) => (
            <div key={label} className="flex-1 flex flex-col gap-1.5 items-center">
              <div
                className="h-1.5 w-full rounded-full transition-colors"
                style={{ background: i <= step ? "var(--teal)" : "var(--bg-sunken)" }}
                aria-hidden="true"
              />
              <span
                className="text-[9px] font-medium hidden sm:block text-center leading-tight"
                style={{ color: i === step ? "var(--teal-text)" : "var(--text-muted)" }}
              >
                {label}
              </span>
            </div>
          ))}
        </div>

        <div className="card p-6 md:p-7 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={step} variants={slideVariants} initial="enter" animate="center" exit="exit" className="flex flex-col gap-4">

              {step === 0 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Tell us about your clinic</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>This appears on your dashboard and reports.</p>
                  </div>
                  <Field label="Clinic Name" icon={Building2}>
                    <input className={inputClass} style={inputStyle} value={form.clinicName}
                      onChange={(e) => update("clinicName", e.target.value)} placeholder="Radiance MedSpa & Wellness" required />
                  </Field>
                  <Field label="Website" icon={Globe} hint="Optional — helps us match your brand voice.">
                    <input className={inputClass} style={inputStyle} value={form.website}
                      onChange={(e) => update("website", e.target.value)} placeholder="https://radiancemedspa.com" type="url" />
                  </Field>
                </>
              )}

              {step === 1 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>How do we reach you?</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>We&apos;ll verify your email immediately to streamline sign-in.</p>
                  </div>
                  <Field label="Clinic Main Phone Number" icon={Phone} hint="The number your AI Receptionist will answer via call forwarding.">
                    <input className={inputClass} style={inputStyle} value={form.phoneNumber}
                      onChange={(e) => update("phoneNumber", e.target.value)} placeholder="+1 (305) 555-0182" type="tel" required />
                  </Field>
                  <Field label="Staff Transfer / Escalation Number (Optional)" icon={PhoneForwarded} hint="Back-line or on-call cell for urgent transfers (must differ from your main line).">
                    <input className={inputClass} style={inputStyle} value={form.escalationPhoneNumber}
                      onChange={(e) => update("escalationPhoneNumber", e.target.value)} placeholder="+1 (305) 555-0199" type="tel" />
                  </Field>
                  <Field label="Contact Email" icon={Mail} hint="Where we'll send setup updates and your dashboard invite.">
                    <input className={inputClass} style={inputStyle} value={form.contactEmail}
                      onChange={(e) => update("contactEmail", e.target.value)} placeholder="you@clinic.com" type="email" required />
                  </Field>
                </>
              )}

              {step === 2 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>What do you use for bookings?</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>We build custom EMR/PMS integrations within 14 business days if yours isn&apos;t listed.</p>
                  </div>
                  <Field label="EMR / PMS / Booking Software" icon={Database}>
                    <select className={`${inputClass} appearance-none cursor-pointer`} style={inputStyle}
                      value={form.crmProvider} onChange={(e) => update("crmProvider", e.target.value as CrmProvider)} required>
                      <option value="" disabled>Select one…</option>
                      {CRM_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </Field>
                  {form.crmProvider === "other" && (
                    <Field label="Which system do you use?" icon={Database}>
                      <input className={inputClass} style={inputStyle} value={form.crmOtherName}
                        onChange={(e) => update("crmOtherName", e.target.value)} placeholder="e.g. Zenoti, Nextech, Aesthetic Record" required />
                    </Field>
                  )}
                </>
              )}

              {step === 3 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Choose your plan</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>Includes custom integration within 14 business days and free Database Reactivation.</p>
                  </div>
                  <PlanSelector selected={form.planTier} onSelect={(tier) => update("planTier", tier)} />
                </>
              )}

              {step === 4 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Name your AI Receptionist</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                      This is how it introduces itself on every call — e.g. &quot;Thank you for calling {form.clinicName || "your clinic"}, this is ___.&quot;
                    </p>
                  </div>
                  <Field label="Receptionist Name" icon={Bot}>
                    <input className={inputClass} style={inputStyle} value={form.receptionistName}
                      onChange={(e) => update("receptionistName", e.target.value)} placeholder="Aria" required />
                  </Field>
                </>
              )}

              {step === 5 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Review &amp; sign</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>Last step before payment.</p>
                  </div>
                  <DocumentSigner
                    signerName={form.signerName}
                    onSignerNameChange={(name) => update("signerName", name)}
                    allSigned={docsSigned}
                    onAllSignedChange={setDocsSigned}
                    onDocumentsLoaded={setLegalDocuments}
                  />
                </>
              )}

              {step === 6 && (
                <>
                  <div>
                    <h2 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Payment</h2>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                      Secure checkout — processed by Dodo Payments ($1,000 setup + monthly plan).
                    </p>
                  </div>
                  {loadingCheckout || !checkoutUrl ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                      <Loader2 size={24} className="animate-spin" style={{ color: "var(--teal)" }} aria-hidden="true" />
                      <p className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>Preparing checkout session…</p>
                      <button
                        type="button"
                        onClick={handlePaymentBypass}
                        className="mt-2 text-xs font-semibold underline text-teal-600 dark:text-teal-400 cursor-pointer"
                      >
                        Skip and complete account password setup now
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <EmbeddedCheckout
                        checkoutUrl={checkoutUrl}
                        onClosed={() => setStep(7)}
                        onError={() => setPaymentPending(true)}
                      />
                      <div className="pt-2 text-center border-t" style={{ borderColor: "var(--border-subtle)" }}>
                        <button
                          type="button"
                          onClick={handlePaymentBypass}
                          className="text-xs font-semibold py-1.5 transition-colors cursor-pointer hover:underline"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Complete payment later? Set up your password now &rarr;
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {step === 7 && clinicId && (
                <AccountStep
                  clinicId={clinicId}
                  contactEmail={form.contactEmail}
                  paymentPending={paymentPending}
                />
              )}

              {error && (
                <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl text-xs" style={{ background: "var(--error-surface)", color: "var(--error-text)" }} role="alert">
                  <AlertCircle size={14} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {step < 6 && (
            <div className="flex items-center gap-3 mt-6">
              {step > 0 && (
                <button
                  type="button"
                  onClick={back}
                  disabled={checkingEmail || creatingClinic}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors"
                  style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> Back
                </button>
              )}
              <div className="flex-1" />
              <button
                type="button"
                onClick={next}
                disabled={!stepValid() || checkingEmail || creatingClinic}
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                style={{ background: "var(--teal)", color: "#fff" }}
              >
                {(checkingEmail || creatingClinic) && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
                {checkingEmail ? "Checking email…" : creatingClinic ? "Saving…" : "Continue"}{" "}
                {!checkingEmail && !creatingClinic && <ArrowRight size={14} aria-hidden="true" />}
              </button>
            </div>
          )}

          <div className="mt-5 pt-3 border-t text-center text-[11px]" style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}>
            Stuck or having an issue with onboarding?{" "}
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

        <p className="text-center text-xs" style={{ color: "var(--text-muted)" }}>
          Already have an account?{" "}
          <a href="/login" className="font-semibold" style={{ color: "var(--teal-text)" }}>Sign in</a>
        </p>
      </div>

      <SupportModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        sourceApp="app.pyrexxai.com/signup"
        clinicId={clinicId || resumableClinicId}
        defaultEmail={form.contactEmail}
        defaultName={form.signerName || form.clinicName}
        diagnostics={{
          wizardStep: STEPS[step],
          clinicName: form.clinicName || null,
          crmProvider: form.crmProvider || null,
          planTier: form.planTier || null,
          referralCode: referralCode || null,
        }}
      />
    </div>
  );
}