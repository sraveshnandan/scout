import { PricingView } from "@/components/app/pricing-view";
import { getCurrentUser } from "@/lib/auth";

export default async function PricingPage() {
  const user = await getCurrentUser();
  return <PricingView signedIn={Boolean(user)} />;
}
