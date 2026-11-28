import { LandingPageRedesign } from "@/components/app/landing-page-redesign";
import { getCurrentUser } from "@/lib/auth";

export default async function PreviewRedesignPage() {
  const user = await getCurrentUser();
  return <LandingPageRedesign signedIn={Boolean(user)} />;
}
