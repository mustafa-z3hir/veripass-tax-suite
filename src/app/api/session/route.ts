import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { LOCALE_COOKIE, MODE_COOKIE, TENANT_COOKIE, getSessionContext } from "@/lib/session";

const SwitchSchema = z.object({
  tenantSlug: z.string().min(1).optional(),
  mode: z.enum(["CORPORATE_MODE", "ASSURANCE_AUDIT_MODE"]).optional(),
  locale: z.enum(["tr", "en"]).optional(),
});

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    const tenants = await prisma.tenant.findMany({
      select: { slug: true, legalName: true, sector: true, city: true },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({ session: ctx, tenants });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = SwitchSchema.parse(await req.json());
    const res = NextResponse.json({ ok: true });
    if (body.tenantSlug) {
      res.cookies.set(TENANT_COOKIE, body.tenantSlug, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    if (body.mode) {
      res.cookies.set(MODE_COOKIE, body.mode, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    if (body.locale) {
      res.cookies.set(LOCALE_COOKIE, body.locale, { path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    return res;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
