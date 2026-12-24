import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { buildDppJsonLd } from "@/lib/dpp/jsonld";

export async function GET(
  req: Request,
  context: { params: Promise<{ gtin: string; batchNo: string }> },
) {
  const { gtin, batchNo } = await context.params;
  const decodedBatch = decodeURIComponent(batchNo);

  const passport = await prisma.digitalProductPassport.findUnique({
    where: { gtin_batchNo: { gtin, batchNo: decodedBatch } },
    include: {
      tenant: true,
      product: { include: { facility: true } },
    },
  });

  if (!passport) {
    return NextResponse.json({ error: "Dijital Ürün Pasaportu bulunamadı" }, { status: 404 });
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const digitalLinkUrl = `${baseUrl}${passport.digitalLinkPath}`;
  const composition = Array.isArray(passport.composition)
    ? (passport.composition as Array<{ material: string; materialEn?: string; pct: number }>)
    : [];

  const jsonld = buildDppJsonLd({
    id: passport.id,
    digitalLinkUrl,
    gtin: passport.gtin,
    batchNo: passport.batchNo,
    status: passport.status,
    productNameTr: passport.product.nameTr,
    productNameEn: passport.product.nameEn,
    cnCode: passport.product.cnCode,
    sector: passport.product.sector,
    manufacturerName: passport.tenant.legalName,
    manufacturerCountry: passport.tenant.country,
    facilityName: passport.product.facility.name,
    facilityMasked: passport.product.facility.maskOnPublicDpp,
    embeddedTco2PerT: passport.embeddedTco2PerT,
    carbonVerified: passport.carbonVerified,
    recycledContentPct: passport.recycledContentPct,
    composition,
    productionDate: passport.productionDate?.toISOString() ?? null,
    publishedAt: passport.publishedAt?.toISOString() ?? null,
    payloadHash: passport.payloadHash,
  });

  const accept = req.headers.get("accept") ?? "";
  const { searchParams } = new URL(req.url);
  const wantsJsonLd =
    accept.includes("application/ld+json") || searchParams.get("format") === "jsonld";

  return new NextResponse(JSON.stringify(jsonld, null, 2), {
    status: 200,
    headers: {
      "Content-Type": wantsJsonLd
        ? "application/ld+json; charset=utf-8"
        : "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
