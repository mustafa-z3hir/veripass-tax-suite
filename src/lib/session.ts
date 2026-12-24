import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import type { AccessMode } from "@/lib/rbac";

export const TENANT_COOKIE = "complyos_tenant";
export const MODE_COOKIE = "complyos_mode";
export const LOCALE_COOKIE = "complyos_locale";

export interface SessionContext {
  tenant: {
    id: string;
    slug: string;
    legalName: string;
    vkn: string;
    city: string;
    sector: string;
    isBistListed: boolean;
    defaultLocale: "tr" | "en";
  };
  user: {
    id: string;
    email: string;
    fullName: string;
    title: string | null;
  };
  mode: AccessMode;
  role: string;
  locale: "tr" | "en";
}

export async function getSessionContext(req?: Request): Promise<SessionContext> {
  const cookieStore = await cookies();
  const headerTenant = req?.headers.get("x-tenant-slug");
  const headerMode = req?.headers.get("x-access-mode") as AccessMode | null;

  const tenantSlug = headerTenant || cookieStore.get(TENANT_COOKIE)?.value || "anadolu-metal";
  const requestedMode = (headerMode ||
    cookieStore.get(MODE_COOKIE)?.value ||
    "CORPORATE_MODE") as AccessMode;
  const locale = (cookieStore.get(LOCALE_COOKIE)?.value === "en" ? "en" : "tr") as "tr" | "en";

  const tenant =
    (await prisma.tenant.findUnique({ where: { slug: tenantSlug } })) ??
    (await prisma.tenant.findFirst({ orderBy: { createdAt: "asc" } }));

  if (!tenant) {
    throw new Error("Veritabanında kayıtlı tenant bulunamadı. Lütfen seed çalıştırın.");
  }

  const membership =
    (await prisma.membership.findFirst({
      where: { tenantId: tenant.id, mode: requestedMode },
      include: { user: true },
    })) ??
    (await prisma.membership.findFirst({
      where: { tenantId: tenant.id },
      include: { user: true },
    }));

  if (!membership) {
    throw new Error(`Tenant '${tenant.slug}' için üyelik kaydı bulunamadı.`);
  }

  return {
    tenant: {
      id: tenant.id,
      slug: tenant.slug,
      legalName: tenant.legalName,
      vkn: tenant.vkn,
      city: tenant.city,
      sector: tenant.sector,
      isBistListed: tenant.isBistListed,
      defaultLocale: tenant.defaultLocale,
    },
    user: {
      id: membership.user.id,
      email: membership.user.email,
      fullName: membership.user.fullName,
      title: membership.user.title,
    },
    mode: membership.mode,
    role: membership.role,
    locale,
  };
}
