import { Suspense } from "react";
import OnboardingWizard from "@/components/onboarding/OnboardingWizard";

export const metadata = { title: "Get Started | Pyrexx AI" };

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <OnboardingWizard />
    </Suspense>
  );
}