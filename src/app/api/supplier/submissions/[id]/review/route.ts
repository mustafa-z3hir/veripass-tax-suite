import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const ReviewSubSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "SUPPLIER_SUBMISSION_REVIEW");

    const { id } = await context.params;
    const { decision } = ReviewSubSchema.parse(await req.json());

    const sub = await prisma.supplierSubmission.findFirst({
      where: { id, supplier: { tenantId: ctx.tenant.id } },
    });
    if (!sub) {
      return NextResponse.json({ error: "Tedarikçi beyanı bulunamadı." }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.supplierSubmission.update({
        where: { id: sub.id },
        data: {
          status: decision,
          reviewedBy: ctx.user.id,
          reviewedAt: new Date(),
        },
        select: {
          id: true,
          supplierId: true,
          cnCode: true,
          declaredSeeTco2PerT: true,
          tradeSecretShield: true,
          status: true,
          reviewedAt: true,
        },
      });

      if (decision === "APPROVED") {
        await tx.bomComponent.updateMany({
          where: { supplierId: sub.supplierId },
          data: {
            seeTco2PerT: sub.declaredSeeTco2PerT,
            seeSource: "SUPPLIER_VERIFIED",
          },
        });
      }

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: `SUPPLIER.SUBMISSION_${decision}`,
          entityType: "SupplierSubmission",
          entityId: sub.id,
          payload: {
            supplierId: sub.supplierId,
            declaredSeeTco2PerT: sub.declaredSeeTco2PerT,
            decision,
          },
        },
        { tx },
      );

      return next;
    });

    return NextResponse.json({ submission: updated });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
