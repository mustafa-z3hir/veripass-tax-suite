import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const ReviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  cnCode: z.string().optional(),
  reviewNote: z.string().max(500).optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "INVOICE_REVIEW");

    const { id } = await context.params;
    const body = ReviewSchema.parse(await req.json());

    const line = await prisma.invoiceLine.findFirst({
      where: { id, invoice: { tenantId: ctx.tenant.id } },
      include: { invoice: true },
    });
    if (!line) {
      return NextResponse.json({ error: "Fatura satırı bulunamadı." }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.invoiceLine.update({
        where: { id: line.id },
        data: {
          reviewStatus: body.decision,
          cnCode: body.cnCode ? body.cnCode.replace(/\D/g, "") : line.cnCode,
          reviewedBy: ctx.user.id,
          reviewedAt: new Date(),
          reviewNote: body.reviewNote,
        },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: `INVOICE_LINE.${body.decision}`,
          entityType: "InvoiceLine",
          entityId: line.id,
          payload: {
            invoiceNo: line.invoice.invoiceNo,
            lineNo: line.lineNo,
            decision: body.decision,
            cnCode: next.cnCode,
            reviewNote: body.reviewNote ?? null,
          },
        },
        { tx },
      );
      return next;
    });

    return NextResponse.json({ line: updated });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
