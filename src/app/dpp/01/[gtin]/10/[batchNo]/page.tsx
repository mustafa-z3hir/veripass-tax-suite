import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { buildDigitalLinkUrl, generateDppQrSvg } from "@/lib/dpp/gs1";
import { PublicDppView } from "@/components/PublicDppView";

export const dynamic = "force-dynamic";

export default async function PublicDppPage({
  params,
}: {
  params: Promise<{ gtin: string; batchNo: string }>;
}) {
  const { gtin, batchNo } = await params;
  const decodedBatch = decodeURIComponent(batchNo);

  const passport = await prisma.digitalProductPassport.findUnique({
    where: { gtin_batchNo: { gtin, batchNo: decodedBatch } },
    include: {
      tenant: true,
      product: { include: { facility: true } },
    },
  });

  if (!passport) {
    notFound();
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const fullUrl = buildDigitalLinkUrl(baseUrl, passport.gtin, passport.batchNo);
  const qrSvg = await generateDppQrSvg(fullUrl);

  const composition = Array.isArray(passport.composition)
    ? (passport.composition as Array<{ material: string; materialEn?: string; pct: number }>)
    : [];

  const circularityInfo =
    passport.product.circularityInfo && typeof passport.product.circularityInfo === "object"
      ? (passport.product.circularityInfo as {
          recyclabilityPct?: number;
          repairabilityScore?: string;
          dismantlingNoteTr?: string;
          dismantlingNoteEn?: string;
        })
      : null;

  return (
    <PublicDppView
      data={{
        id: passport.id,
        gtin: passport.gtin,
        batchNo: passport.batchNo,
        digitalLinkPath: passport.digitalLinkPath,
        status: passport.status,
        productNameTr: passport.product.nameTr,
        productNameEn: passport.product.nameEn,
        sku: passport.product.sku,
        cnCode: passport.product.cnCode,
        sector: passport.product.sector,
        manufacturerName: passport.tenant.legalName,
        manufacturerVkn: passport.tenant.vkn,
        manufacturerCountry: passport.tenant.country,
        facilityName: passport.product.facility.name,
        facilityCity: passport.product.facility.city,
        facilityUnLocode: passport.product.facility.unLocode,
        facilityMasked: passport.product.facility.maskOnPublicDpp,
        embeddedTco2PerT: passport.embeddedTco2PerT,
        carbonVerified: passport.carbonVerified,
        recycledContentPct: passport.recycledContentPct,
        composition,
        circularityInfo,
        productionDate: passport.productionDate?.toISOString() ?? null,
        publishedAt: passport.publishedAt?.toISOString() ?? null,
        payloadHash: passport.payloadHash,
        qrSvg,
      }}
    />
  );
}
