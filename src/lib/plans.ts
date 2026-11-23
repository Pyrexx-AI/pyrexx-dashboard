/**
 * Pricing Tiers — Single Source of Truth (Pyrexx AI)
 * ───────────────────────────────────────────────────────────────
 * Overflow:  $1,000 initial implementation + $1,000/mo
 * Full-Time: $1,000 initial implementation + $1,500/mo
 * Database Reactivation is included FREE with every active plan.
 */
import type { PlanTier } from "@/types/database";

export interface PlanDefinition {
  tier: PlanTier;
  name: string;
  setupPriceCents: number;
  setupLabel: string;
  priceCents: number;
  priceLabel: string;
  tagline: string;
  features: string[];
  dodoProductIdEnvVar: string;
  available: boolean;
}

export const PLANS: Record<Exclude<PlanTier, "usage_based">, PlanDefinition> & {
  usage_based: PlanDefinition;
} = {
  overflow: {
    tier: "overflow",
    name: "Overflow AI Receptionist",
    setupPriceCents: 100000,
    setupLabel: "+ $1,000 initial setup",
    priceCents: 100000,
    priceLabel: "$1,000/mo",
    tagline: "Covers after-hours, weekends & staff breaks",
    features: [
      "Answers calls outside business hours & breaks",
      "Books directly into your clinic EMR/PMS",
      "Free Database Reactivation add-on included",
      "14-business-day white-glove deployment",
      "Full call summaries & real-time analytics",
    ],
    dodoProductIdEnvVar: "DODO_PRODUCT_ID_OVERFLOW",
    available: true,
  },
  full_time: {
    tier: "full_time",
    name: "Full-Time AI Receptionist",
    setupPriceCents: 100000,
    setupLabel: "+ $1,000 initial setup",
    priceCents: 150000,
    priceLabel: "$1,500/mo",
    tagline: "Handles 100% of inbound calls 24/7",
    features: [
      "Answers 100% of inbound calls with zero hold",
      "Books & reschedules directly into your EMR/PMS",
      "Free Database Reactivation add-on included",
      "14-business-day white-glove deployment",
      "Weekly voice tuning & priority support",
    ],
    dodoProductIdEnvVar: "DODO_PRODUCT_ID_FULLTIME",
    available: true,
  },
  usage_based: {
    tier: "usage_based",
    name: "Usage Based Agent",
    setupPriceCents: 0,
    setupLabel: "",
    priceCents: 0,
    priceLabel: "Coming soon",
    tagline: "Pay only for the minutes you use",
    features: [],
    dodoProductIdEnvVar: "DODO_PRODUCT_ID_USAGE_BASED",
    available: false,
  },
};

export const SELECTABLE_PLANS: PlanDefinition[] = Object.values(PLANS).filter(
  (p) => p.available
);

export function getPlan(tier: PlanTier): PlanDefinition {
  return PLANS[tier];
}