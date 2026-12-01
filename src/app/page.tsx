import { redirect } from "next/navigation";
import { requireServerAuth } from "@/lib/server-auth";
import { forRole } from "@/lib/routeAuthorization";
import { HomePageClient } from "@/components/home/HomePageClient";

/**
 * Root Operational Dashboard (Beranda Komando), Super Admin only.
 * The proxy already sends every other role to its landing module; this guard
 * repeats that decision in case the page is reached without the proxy.
 */
export default async function HomePage() {
  const user = await requireServerAuth();
  const policy = forRole(user.role);

  if (!policy.canVisit("/")) {
    redirect(policy.resolveLanding());
  }

  return <HomePageClient />;
}
