import { prisma } from "@/lib/db";
import { DashboardApp } from "@/components/DashboardApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tenants = await prisma.tenant.findMany({
    select: { slug: true, legalName: true, sector: true },
    orderBy: { createdAt: "asc" },
  });

  return <DashboardApp initialTenants={tenants} />;
}
