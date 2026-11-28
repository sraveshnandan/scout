import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

// Signed-in users don't need the sign-in / sign-up pages.
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/dashboard");
  return children;
}
