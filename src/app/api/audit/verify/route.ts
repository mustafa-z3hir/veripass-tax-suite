import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { verifyTenantChain } from "@/lib/audit/ledger.server";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "AUDIT_VERIFY_CHAIN");

    const verification = await verifyTenantChain(prisma, ctx.tenant.id);
    const logs = await prisma.auditLog.findMany({
      where: { tenantId: ctx.tenant.id },
      orderBy: { seq: "desc" },
      take: 30,
    });

    return NextResponse.json({ verification, logs });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 500 },
    );
  }
}
