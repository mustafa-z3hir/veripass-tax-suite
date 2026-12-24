import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { payloadHash, sha256Hex } from "@/lib/audit/ledger";
import { parseUblInvoice } from "@/lib/domain/ubl";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const IngestSchema = z.object({
  fileName: z.string().min(1).max(255),
  xmlContent: z.string().min(20),
});

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "INVOICE_INGEST");

    const { fileName, xmlContent } = IngestSchema.parse(await req.json());
    const docHash = sha256Hex(xmlContent);

    const existing = await prisma.document.findUnique({
      where: { tenantId_sha256: { tenantId: ctx.tenant.id, sha256: docHash } },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Bu e-Fatura XML dosyası daha önce sisteme yüklenmiş (SHA-256 eşleşmesi)." },
        { status: 409 },
      );
    }

    const parsed = parseUblInvoice(xmlContent);
    const facility = await prisma.facility.findFirst({ where: { tenantId: ctx.tenant.id } });

    const result = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: {
          tenantId: ctx.tenant.id,
          kind: "EINVOICE_XML",
          source: "UPLOAD",
          fileName,
          mimeType: "application/xml",
          sizeBytes: Buffer.byteLength(xmlContent, "utf8"),
          sha256: docHash,
          content: xmlContent,
          uploadedBy: ctx.user.id,
        },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: "DOCUMENT.INGESTED",
          entityType: "Document",
          entityId: doc.id,
          payload: { fileName, sha256: docHash, invoiceId: parsed.invoiceId },
        },
        { tx },
      );

      const inv = await tx.invoice.create({
        data: {
          tenantId: ctx.tenant.id,
          documentId: doc.id,
          facilityId: facility?.id ?? null,
          invoiceNo: parsed.invoiceId,
          uuid: parsed.uuid,
          profileId: parsed.profileId,
          issueDate: new Date(parsed.issueDate || new Date().toISOString().slice(0, 10)),
          supplierName: parsed.supplierName || "Bilinmeyen Satıcı",
          supplierVkn: parsed.supplierVkn || "0000000000",
          customerName: parsed.customerName || ctx.tenant.legalName,
          customerVkn: parsed.customerVkn || ctx.tenant.vkn,
          currency: parsed.currency,
          payableAmount: parsed.payableAmount,
        },
      });

      const createdLines = [];
      for (const line of parsed.lines) {
        const linePayload = {
          invoiceNo: parsed.invoiceId,
          lineNo: line.lineId,
          description: line.description,
          quantity: line.quantity,
          unitCode: line.unitCode,
          category: line.category,
          normalizedQuantity: line.normalizedQuantity,
          normalizedUnit: line.normalizedUnit,
        };
        const lHash = payloadHash(linePayload);
        const created = await tx.invoiceLine.create({
          data: {
            invoiceId: inv.id,
            lineNo: line.lineId,
            description: line.description,
            quantity: line.quantity,
            unitCode: line.unitCode,
            amount: line.amount,
            currency: line.currency,
            cnCode: line.gtip,
            category: line.category,
            normalizedQuantity: line.normalizedQuantity,
            normalizedUnit: line.normalizedUnit,
            confidence: line.confidence,
            classifierReason: line.reason,
            reviewStatus: line.needsReview ? "PENDING_REVIEW" : "AUTO_ACCEPTED",
            lineHash: lHash,
          },
        });

        await appendAuditLog(
          prisma,
          {
            tenantId: ctx.tenant.id,
            actorId: ctx.user.id,
            actorMode: ctx.mode,
            action: line.needsReview ? "INVOICE_LINE.FLAGGED_FOR_REVIEW" : "INVOICE_LINE.CLASSIFIED",
            entityType: "InvoiceLine",
            entityId: created.id,
            payload: { ...linePayload, confidence: line.confidence, lineHash: lHash },
          },
          { tx },
        );
        createdLines.push(created);
      }

      return { doc, invoice: inv, lines: createdLines };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (e) {
    const msg = (e as Error).message;
    const status = msg.includes("Yetki reddedildi") ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
