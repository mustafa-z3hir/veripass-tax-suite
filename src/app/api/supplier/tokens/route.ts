import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

function hashToken(raw: string): string {
  const pepper = process.env.SUPPLIER_TOKEN_PEPPER ?? "change-me-in-production";
  return createHash("sha256").update(`${pepper}:${raw}`).digest("hex");
}

const CreateTokenSchema = z.object({
  supplierId: z.string().min(1),
  requestedCn: z.string().optional(),
  message: z.string().max(500).optional(),
  expiresInDays: z.number().int().min(1).max(365).default(30),
});

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    const tokens = await prisma.supplierAccessToken.findMany({
      where: { tenantId: ctx.tenant.id },
      include: {
        supplier: true,
        submissions: {
          orderBy: { createdAt: "desc" },
          // TİCARİ SIR KALKANI: confidentialPayload alanı alıcıya ASLA döndürülmez
          select: {
            id: true,
            cnCode: true,
            declaredSeeTco2PerT: true,
            tradeSecretShield: true,
            verificationNote: true,
            status: true,
            reviewedBy: true,
            reviewedAt: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ tokens });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "SUPPLIER_INVITE");

    const body = CreateTokenSchema.parse(await req.json());
    const supplier = await prisma.supplier.findFirst({
      where: { id: body.supplierId, tenantId: ctx.tenant.id },
    });
    if (!supplier) {
      return NextResponse.json({ error: "Tedarikçi bulunamadı." }, { status: 404 });
    }

    const rawToken = randomBytes(20).toString("hex");
    const expiresAt = new Date(Date.now() + body.expiresInDays * 24 * 60 * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      const tok = await tx.supplierAccessToken.create({
        data: {
          tenantId: ctx.tenant.id,
          supplierId: supplier.id,
          tokenHash: hashToken(rawToken),
          tokenPrefix: rawToken.slice(0, 8),
          requestedCn: body.requestedCn ?? supplier.cnCode,
          message: body.message,
          expiresAt,
          createdBy: ctx.user.id,
        },
        include: { supplier: true },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: "SUPPLIER.TOKEN_ISSUED",
          entityType: "SupplierAccessToken",
          entityId: tok.id,
          payload: { supplierId: supplier.id, tokenPrefix: tok.tokenPrefix, expiresAt },
        },
        { tx },
      );

      return tok;
    });

    return NextResponse.json(
      {
        token: created,
        uploadPath: `/supplier-upload/${rawToken}`,
      },
      { status: 201 },
    );
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
