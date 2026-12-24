import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import {
  computeCbamCost,
  computeFacilityEmissions,
  computeProductSee,
} from "@/lib/domain/cbam";
import { buildCbamExportJson, buildCbamExportXml } from "@/lib/domain/cbam-xml";
import { DEFAULT_FACTORS } from "@/lib/domain/factors";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "CBAM_EXPORT");

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") === "json" ? "json" : "xml";
    const year = Number(searchParams.get("year") ?? "2026");
    const euEtsPriceEur = Number(searchParams.get("euEts") ?? "85");
    const trEtsPriceEur = Number(searchParams.get("trEts") ?? "25");
    const trFreeAllocationShare = Number(searchParams.get("trFree") ?? "0");

    const facility = await prisma.facility.findFirst({
      where: { tenantId: ctx.tenant.id },
      include: { activities: { orderBy: { periodYear: "desc" } } },
    });
    const act = facility?.activities[0] ?? {
      electricityMwh: 0,
      naturalGasSm3: 0,
      dieselLitre: 0,
      processTco2: 0,
    };

    const facEmissions = computeFacilityEmissions(
      {
        electricityMwh: act.electricityMwh,
        naturalGasSm3: act.naturalGasSm3,
        dieselLitre: act.dieselLitre,
        processTco2: act.processTco2,
      },
      DEFAULT_FACTORS,
    );

    const products = await prisma.product.findMany({
      where: { tenantId: ctx.tenant.id },
      include: { bom: true },
      orderBy: { sku: "asc" },
    });

    const exportInput = {
      reportingYear: year,
      declarantName: ctx.tenant.legalName,
      declarantVkn: ctx.tenant.vkn,
      declarantCountry: "TR",
      euEtsPriceEur,
      trEtsPriceEur,
      trFreeAllocationShare,
      engineVersion: "cbam-engine-2026.12-v1",
      factorVersion: DEFAULT_FACTORS.version,
      generatedAtIso: new Date().toISOString(),
      products: products.map((p) => {
        const see = computeProductSee(facEmissions, {
          allocationShare: p.allocationShare,
          productionTonnes: Math.max(1, p.annualProductionT),
          precursors: p.bom.map((b) => ({
            name: b.name,
            tonnesPerTonneProduct: b.tonnesPerTonneProduct,
            seeTco2PerT: b.seeTco2PerT,
          })),
        });
        const cost = computeCbamCost({
          cnCode: p.cnCode,
          exportedTonnes: p.annualEuExportT,
          actualSeeTco2PerT: see.totalSeeTco2PerT,
          euEtsPriceEur,
          trEtsPriceEur,
          trFreeAllocationShare,
          year,
        });
        return {
          sku: p.sku,
          nameEn: p.nameEn,
          cnCode: p.cnCode,
          installationId: facility?.installationId ?? "TR-INST-001",
          unLocode: facility?.unLocode ?? "TRIST",
          country: "TR",
          annualProductionTonnes: p.annualProductionT,
          exportedToEuTonnes: p.annualEuExportT,
          see,
          cost,
        };
      }),
    };

    await appendAuditLog(prisma, {
      tenantId: ctx.tenant.id,
      actorId: ctx.user.id,
      actorMode: ctx.mode,
      action: "CBAM.EXPORTED",
      entityType: "Tenant",
      entityId: ctx.tenant.id,
      payload: { format, year, euEtsPriceEur, trEtsPriceEur, productCount: products.length },
    });

    if (format === "json") {
      const json = buildCbamExportJson(exportInput);
      return new NextResponse(JSON.stringify(json, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="cbam_${ctx.tenant.slug}_${year}.json"`,
        },
      });
    }

    const xml = buildCbamExportXml(exportInput);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="cbam_${ctx.tenant.slug}_${year}.xml"`,
      },
    });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
