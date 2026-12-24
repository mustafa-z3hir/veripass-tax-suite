import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { sha256Hex } from "@/lib/audit/ledger";

function hashToken(raw: string): string {
  const pepper = process.env.SUPPLIER_TOKEN_PEPPER ?? "change-me-in-production";
  return createHash("sha256").update(`${pepper}:${raw}`).digest("hex");
}

const SubmitSchema = z.object({
  cnCode: z.string().min(4).max(12),
  declaredSeeTco2PerT: z.number().min(0).max(50),
  tradeSecretShield: z.boolean().default(true),
  verificationNote: z.string().max(500).optional(),
  /** Ticari sır: kalkan açıkken alıcıya ASLA gösterilmez */
  confidentialDetails: z
    .object({
      unitPriceEur: z.number().optional(),
      rawRecipeNote: z.string().optional(),
    })
    .optional(),
  /** Opsiyonel belge özeti (3.1 sertifika / fatura) */
  certificateFileName: z.string().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> },
) {
  const { token } = await context.params;
  const tok = await prisma.supplierAccessToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      tenant: { select: { id: true, legalName: true, city: true, vkn: true } },
      supplier: { select: { id: true, legalName: true, vkn: true, materialName: true, cnCode: true } },
      submissions: {
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          cnCode: true,
          declaredSeeTco2PerT: true,
          tradeSecretShield: true,
          status: true,
          createdAt: true,
        },
      },
    },
  });

  if (!tok || tok.revokedAt || tok.expiresAt < new Date()) {
    return NextResponse.json(
      { error: "Geçersiz veya süresi dolmuş tedarikçi bağlantısı." },
      { status: 404 },
    );
  }

  return NextResponse.json({
    tokenId: tok.id,
    requestedCn: tok.requestedCn,
    message: tok.message,
    expiresAt: tok.expiresAt,
    buyer: tok.tenant,
    supplier: tok.supplier,
    previousSubmissions: tok.submissions,
  });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await context.params;
    const tok = await prisma.supplierAccessToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { supplier: true, tenant: true },
    });

    if (!tok || tok.revokedAt || tok.expiresAt < new Date()) {
      return NextResponse.json(
        { error: "Geçersiz veya süresi dolmuş tedarikçi bağlantısı." },
        { status: 404 },
      );
    }

    const body = SubmitSchema.parse(await req.json());

    const submission = await prisma.$transaction(async (tx) => {
      let documentId: string | undefined;
      if (body.certificateFileName) {
        const fakeContent = `SUPPLIER_CERT:${tok.supplier.id}:${body.certificateFileName}:${Date.now()}`;
        const doc = await tx.document.create({
          data: {
            tenantId: tok.tenantId,
            kind: "MILL_CERT_3_1",
            source: "SUPPLIER_PORTAL",
            fileName: body.certificateFileName,
            mimeType: "application/pdf",
            sizeBytes: Buffer.byteLength(fakeContent, "utf8"),
            sha256: sha256Hex(fakeContent),
            uploadedBy: `supplier:${tok.supplierId}`,
          },
        });
        documentId = doc.id;

        // AI Sınırı: simüle edilmiş belge alan çıkarımı (yalnızca alan çıkarır, hesaplama YAPMAZ)
        await tx.aiExtraction.create({
          data: {
            tenantId: tok.tenantId,
            documentId: doc.id,
            model: "simulated-cert-extractor-v1",
            fields: {
              cnCode: { value: body.cnCode, confidence: 0.94 },
              declaredSeeTco2PerT: { value: body.declaredSeeTco2PerT, confidence: 0.91 },
            },
            confidence: 0.92,
            reviewStatus: "AUTO_ACCEPTED",
          },
        });
      }

      const created = await tx.supplierSubmission.create({
        data: {
          tokenId: tok.id,
          supplierId: tok.supplierId,
          documentId,
          cnCode: body.cnCode,
          declaredSeeTco2PerT: body.declaredSeeTco2PerT,
          tradeSecretShield: body.tradeSecretShield,
          confidentialPayload: (body.confidentialDetails ?? undefined) as
            | Prisma.InputJsonValue
            | undefined,
          verificationNote: body.verificationNote,
          status: "PENDING",
        },
      });

      await tx.supplierAccessToken.update({
        where: { id: tok.id },
        data: { lastUsedAt: new Date() },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: tok.tenantId,
          actorId: `supplier:${tok.supplierId}`,
          actorMode: "SUPPLIER",
          action: "SUPPLIER.SUBMISSION_CREATED",
          entityType: "SupplierSubmission",
          entityId: created.id,
          payload: {
            supplierId: tok.supplierId,
            cnCode: body.cnCode,
            declaredSeeTco2PerT: body.declaredSeeTco2PerT,
            tradeSecretShield: body.tradeSecretShield,
          },
        },
        { tx },
      );

      return created;
    });

    return NextResponse.json(
      {
        submission: {
          id: submission.id,
          cnCode: submission.cnCode,
          declaredSeeTco2PerT: submission.declaredSeeTco2PerT,
          tradeSecretShield: submission.tradeSecretShield,
          status: submission.status,
        },
      },
      { status: 201 },
    );
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 });
  }
}
