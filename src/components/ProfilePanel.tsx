"use client";

import { useState, useEffect, useTransition } from "react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2, Bot, Users, CreditCard, Bell,
  Calendar, MapPin, Phone, Globe, Clock,
  Database, CheckCircle2, Pencil, UserPlus, LogOut, Download, Loader2, Shield,
  AlertCircle, Mail, X, Gift, Copy, Check
} from "lucide-react";
import Switch from "./ui/Switch";
import SupportModal from "./SupportModal";
import { createClient } from "@/lib/supabase/client";
import { getPlan } from "@/lib/plans";
import type { Database as DB } from "@/types/database";

type Clinic = DB["public"]["Tables"]["clinics"]["Row"];
type Profile = DB["public"]["Tables"]["profiles"]["Row"];

interface IntegrationItem {
  name: string;
  desc: string;
  status: "connected" | "not_connected";
  icon: React.ElementType;
  comingSoon?: boolean;
}

interface NotificationPrefs {
  dailyDigest: boolean;
  missedCallSms: boolean;
  newBookingPush: boolean;
  weeklyReport: boolean;
}

interface BusinessHour {
  day: string;
  time: string;
}

interface ReferralInfo {
  referralCode: string;
  referralUrl: string;
  referrals: { id: string; referred_clinic_name: string; status: string; created_at: string }[];
}

const DEFAULT_PREFS: NotificationPrefs = {
  dailyDigest: true,
  missedCallSms: true,
  newBookingPush: true,
  weeklyReport: false,
};

const DEFAULT_HOURS: BusinessHour[] = [
  { day: "Mon – Fri", time: "8:00 AM – 7:00 PM" },
  { day: "Saturday", time: "9:00 AM – 4:00 PM" },
  { day: "Sunday", time: "Closed" },
];

const VOICE_OPTIONS = [
  { id: "11labs-Cimo", label: "Sarah — Warm & Professional (US English)" },
  { id: "11labs-Adrian", label: "Adrian — Calm & Reassuring (US English)" },
  { id: "11labs-Hailey", label: "Claire — Crisp & Executive (US English)" },
] as const;

const containerV: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.05, ease: "easeOut" } },
};
const itemV: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { type: "spring", stiffness: 320, damping: 28 } },
};

const CRM_PROVIDER_LABELS: Record<string, string> = {
  jane: "Jane App",
  boulevard: "Boulevard",
  mindbody: "Mindbody",
  open_dental: "Open Dental",
  dentrix: "Dentrix",
  eaglesoft: "Eaglesoft",
  simplepractice: "SimplePractice",
  therapynotes: "TherapyNotes",
  chirotouch: "ChiroTouch",
  modmed: "ModMed",
  drchrono: "DrChrono",
  cliniko: "Cliniko",
  vagaro: "Vagaro",
  acuity: "Acuity Scheduling",
  square_appointments: "Square Appointments",
  athenahealth: "AthenaHealth",
  eclinicalworks: "eClinicalWorks",
  hubspot: "HubSpot",
  other: "Custom EMR",
  none: "None",
};

function Section({
  icon: Icon,
  iconBg,
  iconColor,
  title,
  action,
  children,
}: {
  icon: React.ElementType;
  iconBg: string;
  iconColor: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <motion.section variants={itemV} className="card p-4 md:p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-xl flex items-center justify-center" style={{ background: iconBg }}>
            <Icon size={14} style={{ color: iconColor }} aria-hidden="true" />
          </div>
          <h3 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </motion.section>
  );
}

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex items-center gap-1 text-[11px] font-semibold cursor-pointer rounded-lg px-2 py-1 transition-colors"
      style={{ color: "var(--teal-text)", background: "var(--teal-surface)" }}
    >
      <Pencil size={11} aria-hidden="true" /> Edit
    </button>
  );
}

function SimpleModal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0"
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={onClose}
          />
          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 15 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: 15 }}
            className="relative card w-full max-w-md p-0 overflow-hidden"
          >
            <div className="px-5 py-4 flex justify-between items-center border-b" style={{ borderColor: "var(--border-subtle)" }}>
              <h2 className="text-sm font-bold" style={{ color: "var(--text-primary)" }}>{title}</h2>
              <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" style={{ color: "var(--text-muted)" }}>
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="p-5 max-h-[80vh] overflow-y-auto custom-scroll">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

const modalInputClass = "w-full px-3 py-2.5 rounded-xl text-sm outline-none transition-colors";
const modalInputStyle = { background: "var(--bg-sunken)", border: "1px solid var(--border-subtle)", color: "var(--text-primary)" } as const;

export interface ProfilePanelProps {
  clinicId?: string;
  isAdmin?: boolean;
  isInspectionMode?: boolean;
  userEmail?: string;
  minutesUsed?: number;
}

export default function ProfilePanel({
  clinicId,
  isAdmin = false,
  userEmail,
  minutesUsed = 0,
}: ProfilePanelProps) {
  const router = useRouter();
  const [prefs, setPrefs] = useState<NotificationPrefs>(DEFAULT_PREFS);
  const [supportOpen, setSupportOpen] = useState(false);

  const [isPending, startTransition] = useTransition();
  const [billingError, setBillingError] = useState<string | null>(null);

  const [editClinicOpen, setEditClinicOpen] = useState(false);
  const [editClinicForm, setEditClinicForm] = useState({ name: "", phoneNumber: "", website: "" });
  const [editClinicSaving, setEditClinicSaving] = useState(false);
  const [editClinicError, setEditClinicError] = useState<string | null>(null);

  const [editAiOpen, setEditAiOpen] = useState(false);
  const [editAiName, setEditAiName] = useState("");
  const [editGreeting, setEditGreeting] = useState("");
  const [editVoiceId, setEditVoiceId] = useState("11labs-Cimo");
  const [editHours, setEditHours] = useState<BusinessHour[]>(DEFAULT_HOURS);
  const [editAiSaving, setEditAiSaving] = useState(false);
  const [editAiError, setEditAiError] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteSaving, setInviteSaving] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState(false);

  const [referral, setReferral] = useState<ReferralInfo | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [team, setTeam] = useState<Profile[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [viewerRole, setViewerRole] = useState<string | null>(null);

  useEffect(() => {
    if (!clinicId) {
      setLoadingData(false);
      return;
    }

    async function fetchData(id: string) {
      setLoadingData(true);
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      const [clinicRes, teamRes, viewerRes, refRes] = await Promise.all([
        supabase.from("clinics").select("*").eq("id", id).single(),
        supabase.from("profiles").select("*").eq("clinic_id", id),
        user ? supabase.from("profiles").select("role").eq("id", user.id).single() : Promise.resolve({ data: null }),
        fetch(`/api/clinic/referrals?clinicId=${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)),
      ]);

      if (clinicRes.data) {
        setClinic(clinicRes.data);
        const saved = clinicRes.data.notification_preferences as Partial<NotificationPrefs> | null;
        if (saved && typeof saved === "object") {
          setPrefs({ ...DEFAULT_PREFS, ...saved });
        }
      }
      if (teamRes.data) setTeam(teamRes.data);
      if (viewerRes.data) setViewerRole(viewerRes.data.role);
      if (refRes) setReferral(refRes);

      setLoadingData(false);
    }

    fetchData(clinicId);
  }, [clinicId]);

  async function togglePref(key: keyof NotificationPrefs) {
    if (!clinicId) return;
    const prev = prefs;
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);

    try {
      const res = await fetch("/api/clinic/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clinicId, notificationPreferences: next }),
      });
      if (!res.ok) setPrefs(prev);
    } catch {
      setPrefs(prev);
    }
  }

  function handleManageBilling() {
    if (!clinicId) {
      setBillingError("Billing is not available — missing clinic context.");
      return;
    }
    setBillingError(null);
    startTransition(async () => {
      try {
        if (clinic?.dodo_customer_id && clinic.subscription_status === "active") {
          const portalRes = await fetch("/api/billing/portal", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ clinicId }),
          });
          const portalJson = await portalRes.json();
          if (!portalRes.ok) throw new Error(portalJson.error || "Could not open billing portal");
          window.location.href = portalJson.portalUrl;
          return;
        }

        const res = await fetch("/api/billing/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clinicId }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Could not open checkout");
        window.location.href = json.checkoutUrl;
      } catch (err) {
        setBillingError(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  function openEditClinic() {
    setEditClinicForm({
      name: clinic?.name || "",
      phoneNumber: clinic?.phone_number || "",
      website: clinic?.website || "",
    });
    setEditClinicError(null);
    setEditClinicOpen(true);
  }

  async function handleSaveClinicProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!clinicId) return;
    setEditClinicSaving(true);
    setEditClinicError(null);
    try {
      const res = await fetch("/api/clinic/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicId,
          name: editClinicForm.name,
          phoneNumber: editClinicForm.phoneNumber,
          website: editClinicForm.website,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save changes");
      setClinic(json.clinic);
      setEditClinicOpen(false);
    } catch (err) {
      setEditClinicError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setEditClinicSaving(false);
    }
  }

  function openEditAi() {
    const savedHours = Array.isArray(clinic?.business_hours)
      ? (clinic?.business_hours as unknown as BusinessHour[])
      : DEFAULT_HOURS;

    setEditAiName(clinic?.receptionist_name || "Aria");
    setEditGreeting(
      clinic?.greeting_override ||
        `Thank you for calling ${clinic?.name || "us"}, this is ${clinic?.receptionist_name || "Aria"}. How can I help you today?`
    );
    setEditVoiceId(clinic?.voice_id || "11labs-Cimo");
    setEditHours(savedHours);
    setEditAiError(null);
    setEditAiOpen(true);
  }

  async function handleSaveAiSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!clinicId) return;
    setEditAiSaving(true);
    setEditAiError(null);
    try {
      const res = await fetch("/api/clinic/update-voice-agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clinicId,
          receptionistName: editAiName,
          greetingScript: editGreeting,
          voiceId: editVoiceId,
          businessHours: editHours,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update AI voice settings");
      setClinic(json.clinic);
      setEditAiOpen(false);
    } catch (err) {
      setEditAiError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setEditAiSaving(false);
    }
  }

  function openInvite() {
    setInviteEmail("");
    setInviteError(null);
    setInviteSuccess(false);
    setInviteOpen(true);
  }

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!clinicId) return;
    setInviteSaving(true);
    setInviteError(null);
    try {
      const res = await fetch("/api/clinic/invite-team-member", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clinicId, email: inviteEmail }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not send invite");
      setInviteSuccess(true);
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setInviteSaving(false);
    }
  }

  async function handleExportData() {
    if (!clinicId) return;
    setExporting(true);
    try {
      const res = await fetch(`/api/clinic/export-data?clinicId=${encodeURIComponent(clinicId)}`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Could not export data");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `call-records-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Could not export data");
    } finally {
      setExporting(false);
    }
  }

  async function copyReferralLink() {
    if (!referral?.referralUrl) return;
    try {
      await navigator.clipboard.writeText(referral.referralUrl);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      /* ignore */
    }
  }

  if (loadingData) {
    return (
      <div className="w-full h-64 flex flex-col items-center justify-center gap-3">
        <Loader2 size={28} className="animate-spin" style={{ color: "var(--teal)" }} />
        <p className="text-xs font-medium" style={{ color: "var(--text-muted)" }}>Loading clinic profile data...</p>
      </div>
    );
  }

  if (isAdmin && !clinicId) {
    return (
      <div className="w-full flex flex-col items-center justify-center gap-4 py-16 text-center card p-8">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: "var(--teal-surface)" }}>
          <Shield size={24} style={{ color: "var(--teal)" }} aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Executive Administrator Mode</h3>
          <p className="text-xs mt-1 max-w-md" style={{ color: "var(--text-muted)" }}>
            Your account has executive administrator privileges across Pyrexx AI. Manage client clinics, view MRR, and configure integrations in the Command Center.
          </p>
        </div>
        <div className="flex gap-3 mt-2">
          <Link
            href="/admin"
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all shadow-md"
            style={{ background: "var(--teal)", color: "#fff" }}
          >
            Open Admin Command Center &rarr;
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors"
            style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!clinicId) {
    return (
      <div className="w-full flex flex-col items-center justify-center gap-4 py-16 text-center card p-8">
        <div className="w-14 h-14 rounded-2xl flex items-center justify-center" style={{ background: "var(--warning-surface)" }}>
          <AlertCircle size={24} style={{ color: "var(--warning-text)" }} aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-base font-bold" style={{ color: "var(--text-primary)" }}>Account Setup in Progress</h3>
          <p className="text-xs mt-1 max-w-md leading-relaxed" style={{ color: "var(--text-muted)" }}>
            Your account is authenticated ({userEmail || "on file"}), but has not yet been linked to an active clinic workspace.
            Our engineering team will reach out within our 14-business-day deployment window.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 mt-2">
          <button
            type="button"
            onClick={() => setSupportOpen(true)}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer"
            style={{ background: "var(--teal)", color: "#fff" }}
          >
            <Mail size={15} /> Contact Support
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors"
            style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}
          >
            Sign Out
          </button>
        </div>
        <SupportModal
          open={supportOpen}
          onClose={() => setSupportOpen(false)}
          sourceApp="app.pyrexxai.com/profile-unlinked"
          defaultEmail={userEmail || ""}
          diagnostics={{ state: "unlinked_account" }}
        />
      </div>
    );
  }

  const clinicInfo = {
    name: clinic?.name || "Unknown Clinic",
    address: "Location on File",
    phone: clinic?.phone_number || "—",
    website: clinic?.website || "—",
    timezone: "Eastern Time (ET)",
    initials: (clinic?.name || "C")
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase(),
  };

  const activeVoiceLabel =
    VOICE_OPTIONS.find((v) => v.id === (clinic?.voice_id || "11labs-Cimo"))?.label ||
    "Sarah — Warm & Professional (US English)";

  const activeHours = Array.isArray(clinic?.business_hours)
    ? (clinic.business_hours as unknown as BusinessHour[])
    : DEFAULT_HOURS;

  const aiSettings = {
    agentName: clinic?.receptionist_name || "Aria",
    voice: activeVoiceLabel,
    greeting:
      clinic?.greeting_override ||
      `Thank you for calling ${clinic?.name || "us"}, this is ${clinic?.receptionist_name || "Aria"}. How can I help you today?`,
    hours: activeHours,
  };

  const colors = ["#48C4C6", "#8952A5", "#60A5FA", "#F59E0B"];
  const mappedTeamMembers = team.map((m, i) => ({
    name: m.full_name || "Team Member",
    role: m.role.charAt(0).toUpperCase() + m.role.slice(1),
    email: m.role === "owner" ? clinic?.contact_email : "—",
    initials: (m.full_name || "U")
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase(),
    color: colors[i % colors.length],
  }));

  const currentPlanDefinition = clinic?.plan_tier ? getPlan(clinic.plan_tier) : null;
  const plan = {
    name: currentPlanDefinition?.name || "AI Receptionist Plan",
    price: clinic?.plan_price_cents
      ? `$${(clinic.plan_price_cents / 100).toLocaleString()}/month`
      : currentPlanDefinition?.priceLabel || "TBD",
    renewal: clinic?.setup_fee_paid ? "Setup Complete · Free DB Reactivation Included" : "$1,000 Initial Setup Pending",
    minutesUsed,
    minutesIncluded: 2500,
  };

  const isSubActive = clinic?.subscription_status === "active";
  const usagePct = Math.min(100, Math.round((plan.minutesUsed / plan.minutesIncluded) * 100));
  const crmLabel = clinic?.crm_provider
    ? CRM_PROVIDER_LABELS[clinic.crm_provider] || clinic.crm_provider.toUpperCase()
    : "None";

  const integrations: IntegrationItem[] = [
    {
      name: "AI Receptionist Agent",
      desc: "Powers your AI receptionist calls",
      status: clinic?.agent_id ? "connected" : "not_connected",
      icon: Bot,
    },
    {
      name: "Google Calendar",
      desc: "Syncs bookings in real time",
      status: "not_connected",
      icon: Calendar,
      comingSoon: true,
    },
    {
      name: `EMR / PMS (${crmLabel})`,
      desc: "Sync patient appointments & availability",
      status: clinic?.crm_provider && clinic.crm_provider !== "none" ? "connected" : "not_connected",
      icon: Database,
    },
  ];

  return (
    <motion.div variants={containerV} initial="hidden" animate="show" className="flex flex-col gap-4">
      <motion.div variants={itemV}>
        <h2 className="text-lg font-bold" style={{ color: "var(--text-primary)" }}>Profile &amp; Settings</h2>
        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
          Manage your clinic, AI receptionist, team, referrals, and integrations
        </p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 flex flex-col gap-4">
          <Section
            icon={Building2}
            iconBg="var(--teal-surface)"
            iconColor="var(--teal)"
            title="Clinic Profile"
            action={<EditButton label="Edit clinic profile" onClick={openEditClinic} />}
          >
            <div className="flex items-start gap-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center text-lg font-extrabold flex-shrink-0"
                style={{ background: "var(--teal-surface)", color: "var(--teal-text)" }}
                aria-hidden="true"
              >
                {clinicInfo.initials}
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-base font-bold mb-2" style={{ color: "var(--text-primary)" }}>{clinicInfo.name}</h4>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                    <MapPin size={13} style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                    <span className="truncate">{clinicInfo.address}</span>
                  </div>
                  <div className="flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                    <Phone size={13} style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                    <span>{clinicInfo.phone}</span>
                  </div>
                  <div className="flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                    <Globe size={13} style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                    <span>{clinicInfo.website}</span>
                  </div>
                  <div className="flex items-center gap-2" style={{ color: "var(--text-secondary)" }}>
                    <Clock size={13} style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                    <span>{clinicInfo.timezone}</span>
                  </div>
                </dl>
              </div>
            </div>
          </Section>

          <Section
            icon={Bot}
            iconBg="var(--purple-surface)"
            iconColor="var(--purple)"
            title="AI Receptionist"
            action={<EditButton label="Edit AI receptionist settings" onClick={openEditAi} />}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>Agent Name</p>
                  <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{aiSettings.agentName}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>Voice Persona</p>
                  <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{aiSettings.voice}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider mb-2" style={{ color: "var(--text-muted)" }}>Business Hours</p>
                  <ul className="space-y-1" role="list">
                    {aiSettings.hours.map((h) => (
                      <li key={h.day} className="flex justify-between text-xs">
                        <span style={{ color: "var(--text-secondary)" }}>{h.day}</span>
                        <span className="font-medium" style={{ color: "var(--text-primary)" }}>{h.time}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: "var(--text-muted)" }}>Greeting Script</p>
                <div
                  className="rounded-2xl p-3 text-xs italic leading-relaxed"
                  style={{ background: "var(--bg-sunken)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}
                >
                  &quot;{aiSettings.greeting}&quot;
                </div>
              </div>
            </div>
          </Section>

          <Section
            icon={Users}
            iconBg="var(--info-surface)"
            iconColor="var(--info-text)"
            title="Team Members"
            action={
              (isAdmin || viewerRole === "owner") && (
                <button
                  type="button"
                  aria-label="Invite team member"
                  onClick={openInvite}
                  className="flex items-center gap-1 text-[11px] font-semibold cursor-pointer rounded-lg px-2 py-1 transition-colors"
                  style={{ color: "var(--info-text)", background: "var(--info-surface)" }}
                >
                  <UserPlus size={11} aria-hidden="true" /> Invite
                </button>
              )
            }
          >
            <ul className="space-y-3" role="list">
              {mappedTeamMembers.map((m) => (
                <li key={m.name + m.role} className="flex items-center gap-3">
                  <div
                    className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                    style={{ background: m.color }}
                    aria-hidden="true"
                  >
                    {m.initials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{m.name}</p>
                    <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                      {m.role} {m.email !== "—" && `· ${m.email}`}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          {/* Viral Practice Referral Loop */}
          {referral && (
            <Section
              icon={Gift}
              iconBg="var(--teal-surface)"
              iconColor="var(--teal)"
              title="Refer a Colleague Clinic — Earn 1 Free Month"
            >
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                Share your private referral link with another practice owner. When they activate their subscription, they receive priority onboarding and you earn <strong>1 free monthly cycle ($1,000–$1,500 value)</strong> credited automatically.
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={referral.referralUrl}
                  onFocus={(e) => e.target.select()}
                  className="flex-1 px-3 py-2 rounded-xl text-xs font-mono outline-none truncate"
                  style={modalInputStyle}
                />
                <button
                  type="button"
                  onClick={copyReferralLink}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer flex-shrink-0"
                  style={{
                    background: copiedRef ? "var(--success-surface)" : "var(--teal)",
                    color: copiedRef ? "var(--success-text)" : "#fff",
                  }}
                >
                  {copiedRef ? <Check size={13} /> : <Copy size={13} />}
                  {copiedRef ? "Copied" : "Copy Link"}
                </button>
              </div>
              {referral.referrals.length > 0 && (
                <div className="pt-2 border-t space-y-1.5" style={{ borderColor: "var(--border-subtle)" }}>
                  <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                    Your Referrals ({referral.referrals.length})
                  </p>
                  {referral.referrals.map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-xs">
                      <span style={{ color: "var(--text-primary)" }}>{r.referred_clinic_name}</span>
                      <span
                        className="badge text-[10px]"
                        style={{
                          background: r.status === "credited" ? "var(--success-surface)" : "var(--warning-surface)",
                          color: r.status === "credited" ? "var(--success-text)" : "var(--warning-text)",
                        }}
                      >
                        {r.status === "credited" ? "Credited" : "Pending Payment"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Section icon={CreditCard} iconBg="var(--success-surface)" iconColor="var(--success-text)" title="Subscription">
            <div className="flex items-center justify-between mb-3 gap-2">
              <div>
                <p className="text-base font-bold" style={{ color: "var(--text-primary)" }}>{plan.name}</p>
                <p className="text-xs" style={{ color: "var(--text-muted)" }}>{plan.price}</p>
                <p className="text-[11px] mt-0.5" style={{ color: "var(--teal-text)" }}>{plan.renewal}</p>
              </div>
              <span
                className="badge text-[10px]"
                style={{
                  background: isSubActive ? "var(--success-surface)" : "var(--warning-surface)",
                  color: isSubActive ? "var(--success-text)" : "var(--warning-text)",
                }}
              >
                {isSubActive ? <CheckCircle2 size={10} aria-hidden="true" /> : <Clock size={10} aria-hidden="true" />}
                {isSubActive ? "Active" : "Pending Setup"}
              </span>
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1" style={{ color: "var(--text-secondary)" }}>
                <span>Call minutes used (7D)</span>
                <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                  {plan.minutesUsed.toLocaleString()} / {plan.minutesIncluded.toLocaleString()}
                </span>
              </div>
              <div
                className="h-1.5 rounded-full overflow-hidden"
                style={{ background: "var(--bg-sunken)" }}
                role="progressbar"
                aria-valuenow={usagePct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Call minutes used this period"
              >
                <motion.div
                  className="h-full rounded-full"
                  style={{ background: "var(--teal)" }}
                  initial={{ width: 0 }}
                  animate={{ width: `${usagePct}%` }}
                  transition={{ duration: 0.7, ease: "easeOut" }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleManageBilling}
              disabled={isPending}
              className="w-full mt-2 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60"
              style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)", border: "1px solid var(--border-subtle)" }}
            >
              {isPending && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
              {isPending ? "Opening billing…" : isSubActive ? "Manage Billing" : "Complete Payment"}
            </button>
            {billingError && (
              <p className="text-[11px] mt-1.5" style={{ color: "var(--error-text)" }} role="alert">{billingError}</p>
            )}
          </Section>

          <Section icon={Database} iconBg="var(--teal-surface)" iconColor="var(--teal)" title="Integrations">
            <ul className="space-y-3" role="list">
              {integrations.map((i) => {
                const Icon = i.icon;
                const connected = i.status === "connected";
                return (
                  <li key={i.name} className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{ background: connected ? "var(--teal-surface)" : "var(--bg-sunken)" }}
                    >
                      <Icon size={14} style={{ color: connected ? "var(--teal)" : "var(--text-muted)" }} aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate" style={{ color: "var(--text-primary)" }}>{i.name}</p>
                      <p className="text-[10px] truncate" style={{ color: "var(--text-muted)" }}>{i.desc}</p>
                    </div>
                    {connected ? (
                      <span className="badge text-[10px] flex-shrink-0" style={{ background: "var(--success-surface)", color: "var(--success-text)" }}>
                        <CheckCircle2 size={9} aria-hidden="true" /> Connected
                      </span>
                    ) : i.comingSoon ? (
                      <span
                        className="badge text-[10px] flex-shrink-0"
                        style={{ background: "var(--bg-sunken)", color: "var(--text-muted)" }}
                        title="Google Calendar sync isn't built yet"
                      >
                        Coming soon
                      </span>
                    ) : (
                      <span
                        className="badge text-[10px] flex-shrink-0"
                        style={{ background: "var(--bg-sunken)", color: "var(--text-muted)" }}
                      >
                        Not connected
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>

          <Section icon={Bell} iconBg="var(--warning-surface)" iconColor="var(--warning-text)" title="Notifications">
            <ul className="space-y-3" role="list">
              <li className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Daily call digest</p>
                  <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Email summary every morning</p>
                </div>
                <Switch checked={prefs.dailyDigest} onChange={() => togglePref("dailyDigest")} label="Daily call digest" />
              </li>
              <li className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Missed call SMS</p>
                  <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Text alert for escalated calls</p>
                </div>
                <Switch checked={prefs.missedCallSms} onChange={() => togglePref("missedCallSms")} label="Missed call SMS alerts" />
              </li>
              <li className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>New booking alerts</p>
                  <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>Push notification on booking</p>
                </div>
                <Switch checked={prefs.newBookingPush} onChange={() => togglePref("newBookingPush")} label="New booking push notifications" />
              </li>
            </ul>
          </Section>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleExportData}
              disabled={exporting || !clinicId}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {exporting ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Download size={13} aria-hidden="true" />}
              {exporting ? "Exporting…" : "Export Data"}
            </button>
            <button
              type="button"
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)" }}
              onClick={handleSignOut}
            >
              <LogOut size={13} aria-hidden="true" /> Sign Out
            </button>
          </div>

          <p className="text-center text-[11px] pt-1" style={{ color: "var(--text-muted)" }}>
            Issue with onboarding or settings?{" "}
            <button
              type="button"
              onClick={() => setSupportOpen(true)}
              className="font-semibold underline cursor-pointer"
              style={{ color: "var(--teal-text)" }}
            >
              Contact Support
            </button>
          </p>
        </div>
      </div>

      <SimpleModal open={editClinicOpen} title="Edit Clinic Profile" onClose={() => setEditClinicOpen(false)}>
        <form onSubmit={handleSaveClinicProfile} className="flex flex-col gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Clinic Name</label>
            <input
              required
              value={editClinicForm.name}
              onChange={(e) => setEditClinicForm((f) => ({ ...f, name: e.target.value }))}
              className={modalInputClass} style={modalInputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Phone Number</label>
            <input
              required
              value={editClinicForm.phoneNumber}
              onChange={(e) => setEditClinicForm((f) => ({ ...f, phoneNumber: e.target.value }))}
              className={modalInputClass} style={modalInputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Website (optional)</label>
            <input
              value={editClinicForm.website}
              onChange={(e) => setEditClinicForm((f) => ({ ...f, website: e.target.value }))}
              placeholder="https://"
              className={modalInputClass} style={modalInputStyle}
            />
          </div>
          {editClinicError && <p className="text-[11px]" style={{ color: "var(--error-text)" }} role="alert">{editClinicError}</p>}
          <div className="flex gap-2 justify-end mt-2 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <button type="button" onClick={() => setEditClinicOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold transition-colors" style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)" }}>Cancel</button>
            <button type="submit" disabled={editClinicSaving} className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60" style={{ background: "var(--teal)", color: "#fff" }}>
              {editClinicSaving && <Loader2 size={12} className="animate-spin" aria-hidden="true" />} Save Changes
            </button>
          </div>
        </form>
      </SimpleModal>

      <SimpleModal open={editAiOpen} title="Configure AI Receptionist" onClose={() => setEditAiOpen(false)}>
        <form onSubmit={handleSaveAiSettings} className="flex flex-col gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Agent Name</label>
            <input
              required
              value={editAiName}
              onChange={(e) => setEditAiName(e.target.value)}
              className={modalInputClass} style={modalInputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Voice Persona</label>
            <select
              value={editVoiceId}
              onChange={(e) => setEditVoiceId(e.target.value)}
              className={`${modalInputClass} cursor-pointer`}
              style={modalInputStyle}
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Opening Greeting Script</label>
            <textarea
              rows={3}
              required
              value={editGreeting}
              onChange={(e) => setEditGreeting(e.target.value)}
              className={`${modalInputClass} resize-none`}
              style={modalInputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Display Business Hours</label>
            <div className="space-y-2">
              {editHours.map((h, i) => (
                <div key={h.day} className="grid grid-cols-2 gap-2 items-center">
                  <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>{h.day}</span>
                  <input
                    value={h.time}
                    onChange={(e) => {
                      const next = [...editHours];
                      next[i] = { ...next[i], time: e.target.value };
                      setEditHours(next);
                    }}
                    className="px-2.5 py-1.5 rounded-lg text-xs outline-none"
                    style={modalInputStyle}
                  />
                </div>
              ))}
            </div>
          </div>
          {editAiError && <p className="text-[11px]" style={{ color: "var(--error-text)" }} role="alert">{editAiError}</p>}
          <div className="flex gap-2 justify-end mt-2 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            <button type="button" onClick={() => setEditAiOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold transition-colors" style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)" }}>Cancel</button>
            <button type="submit" disabled={editAiSaving} className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60" style={{ background: "var(--teal)", color: "#fff" }}>
              {editAiSaving && <Loader2 size={12} className="animate-spin" aria-hidden="true" />} Save &amp; Sync Agent
            </button>
          </div>
        </form>
      </SimpleModal>

      <SimpleModal open={inviteOpen} title="Invite Team Member" onClose={() => setInviteOpen(false)}>
        {inviteSuccess ? (
          <div className="flex flex-col items-center text-center gap-2 py-2">
            <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ background: "var(--success-surface)" }}>
              <CheckCircle2 size={18} style={{ color: "var(--success-text)" }} aria-hidden="true" />
            </div>
            <p className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>Invite sent to {inviteEmail}</p>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>They&apos;ll get an email with a link to set up their password.</p>
            <button type="button" onClick={() => setInviteOpen(false)} className="mt-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors" style={{ background: "var(--teal)", color: "#fff" }}>Done</button>
          </div>
        ) : (
          <form onSubmit={handleSendInvite} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>Email Address</label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} aria-hidden="true" />
                <input
                  required
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@clinic.com"
                  className={`${modalInputClass} pl-9`} style={modalInputStyle}
                />
              </div>
              <p className="text-[11px] mt-1.5" style={{ color: "var(--text-muted)" }}>
                They&apos;ll be added as a staff member on your clinic&apos;s dashboard.
              </p>
            </div>
            {inviteError && <p className="text-[11px]" style={{ color: "var(--error-text)" }} role="alert">{inviteError}</p>}
            <div className="flex gap-2 justify-end mt-2 pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <button type="button" onClick={() => setInviteOpen(false)} className="px-4 py-2 rounded-xl text-xs font-semibold transition-colors" style={{ background: "var(--bg-sunken)", color: "var(--text-secondary)" }}>Cancel</button>
              <button type="submit" disabled={inviteSaving} className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-60" style={{ background: "var(--teal)", color: "#fff" }}>
                {inviteSaving && <Loader2 size={12} className="animate-spin" aria-hidden="true" />} Send Invite
              </button>
            </div>
          </form>
        )}
      </SimpleModal>

      <SupportModal
        open={supportOpen}
        onClose={() => setSupportOpen(false)}
        sourceApp="app.pyrexxai.com/profile"
        clinicId={clinicId}
        defaultEmail={userEmail || clinic?.contact_email || ""}
        defaultName={clinic?.name || ""}
        diagnostics={{ tab: "profile", subscriptionStatus: clinic?.subscription_status }}
      />
    </motion.div>
  );
}