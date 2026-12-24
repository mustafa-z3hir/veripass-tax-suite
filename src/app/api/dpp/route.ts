import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { canonicalJson, sha256Hex } from "@/lib/audit/ledger";
import {
  buildDigitalLinkPath,
  buildDigitalLinkUrl,
  generateDppQrSvg,
} from "@/lib/dpp/gs1";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const CreateDppSchema = z.object({
  productId: z.string().min(1),
  batchNo: z.string().min(2).max(60),
  embeddedTco2PerT: z.number().min(0).max(100),
  recycledContentPct: z.number().min(0).max(100).optional(),
  carbonVerified: z.boolean().default(false),
});

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

    const passports = await prisma.digitalProductPassport.findMany({
      where: { tenantId: ctx.tenant.id },
      include: { product: true },
      orderBy: { createdAt: "desc" },
    });

    const withQr = await Promise.all(
      passports.map(async (p) => {
        const fullUrl = buildDigitalLinkUrl(baseUrl, p.gtin, p.batchNo);
        const qrSvg = await generateDppQrSvg(fullUrl);
        return { ...p, fullUrl, qrSvg };
      }),
    );

    return NextResponse.json({ passports: withQr });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "DPP_MANAGE");

    const body = CreateDppSchema.parse(await req.json());
    const product = await prisma.product.findFirst({
      where: { id: body.productId, tenantId: ctx.tenant.id },
    });
    if (!product) {
      return NextResponse.json({ error: "Ürün bulunamadı." }, { status: 404 });
    }

    const gtin = product.gtin ?? `08690009${product.cnCode.slice(0, 5)}1`;
    const digitalLinkPath = buildDigitalLinkPath(gtin, body.batchNo);

    const payloadBody = {
      gtin,
      batchNo: body.batchNo,
      cnCode: product.cnCode,
      embeddedTco2PerT: body.embeddedTco2PerT,
      recycledContentPct: body.recycledContentPct ?? product.recycledContentPct,
      carbonVerified: body.carbonVerified,
    };
    const pHash = sha256Hex(canonicalJson(payloadBody));

    const dpp = await prisma.$transaction(async (tx) => {
      const created = await tx.digitalProductPassport.create({
        data: {
          tenantId: ctx.tenant.id,
          productId: product.id,
          gtin,
          batchNo: body.batchNo,
          digitalLinkPath,
          status: "PUBLISHED",
          productionDate: new Date(),
          embeddedTco2PerT: body.embeddedTco2PerT,
          carbonVerified: body.carbonVerified,
          recycledContentPct: body.recycledContentPct ?? product.recycledContentPct,
          composition: product.composition ?? undefined,
          payloadHash: pHash,
          publishedAt: new Date(),
        },
        include: { product: true },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: "DPP.PUBLISHED",
          entityType: "DigitalProductPassport",
          entityId: created.id,
          payload: { digitalLinkPath, payloadHash: pHash },
        },
        { tx },
      );

      return created;
    });

    return NextResponse.json({ passport: dpp }, { status: 201 });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
