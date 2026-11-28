import { redirect } from "next/navigation";
import { AppSidebar } from "@/components/app/app-sidebar";
import { LeadRunProvider } from "@/components/app/lead-run-provider";
import { getUsage } from "@/lib/plans";
import { getCurrentUser } from "@/lib/auth";
import { faviconUrl, getBusinessSwitcherData, getDbUser } from "@/lib/businesses";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const dbUser = await getDbUser();
  const [{ businesses, activeId }, usage] = dbUser
    ? await Promise.all([getBusinessSwitcherData(dbUser.id), getUsage(dbUser.id)])
    : [{ businesses: [], activeId: null }, null];

  return (
    // The provider polls the active business's latest lead run and shows the floating status
    // card, so progress survives navigation between app pages.
    <LeadRunProvider businessId={activeId} initialUsage={usage}>
      <div className="flex min-h-screen flex-col md:flex-row">
        <AppSidebar
          user={{ name: user.name ?? null, email: user.email }}
          businesses={businesses.map((b) => ({
            id: b.id,
            name: b.name,
            website: b.website,
            favicon: faviconUrl(b.website),
          }))}
          activeBusinessId={activeId}
        />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </LeadRunProvider>
  );
}
