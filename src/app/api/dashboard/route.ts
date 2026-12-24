import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { computeCbamCost, computeFacilityEmissions, computeProductSee } from "@/lib/domain/cbam";
import { DEFAULT_FACTORS } from "@/lib/domain/factors";
import { computeTsrs2Summary } from "@/lib/domain/tsrs";
import { getConsolidatedTaxSuite } from "@/lib/domain/taxes/defaults";
import { getSessionContext } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    const tenantId = ctx.tenant.id;

    const [
      facilities,
      products,
      suppliers,
      invoices,
      scenarios,
      passports,
      engagements,
      findings,
      auditCount,
      recentAudits,
    ] = await Promise.all([
      prisma.facility.findMany({
        where: { tenantId },
        include: { activities: { orderBy: { periodYear: "desc" } } },
      }),
      prisma.product.findMany({
        where: { tenantId },
        include: { bom: { include: { supplier: true } }, facility: true },
        orderBy: { sku: "asc" },
      }),
      prisma.supplier.findMany({ where: { tenantId }, orderBy: { legalName: "asc" } }),
      prisma.invoice.findMany({
        where: { tenantId },
        include: {
          lines: { orderBy: { lineNo: "asc" } },
          document: { select: { fileName: true, sha256: true, content: true } },
        },
        orderBy: { issueDate: "desc" },
      }),
      prisma.carbonPriceScenario.findMany({ where: { tenantId }, orderBy: { year: "asc" } }),
      prisma.digitalProductPassport.findMany({
        where: { tenantId },
        include: { product: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.assuranceEngagement.findMany({ where: { tenantId }, orderBy: { createdAt: "desc" } }),
      prisma.auditFinding.findMany({
        where: { tenantId },
        include: { author: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.auditLog.count({ where: { tenantId } }),
      prisma.auditLog.findMany({
        where: { tenantId },
        orderBy: { seq: "desc" },
        take: 15,
      }),
    ]);

    const defaultScenario = scenarios.find((s) => s.isDefault) ?? {
      year: 2026,
      euEtsPriceEur: 85,
      trEtsPriceEur: 25,
      trFreeAllocationShare: 0,
    };

    const primaryFacility = facilities[0];
    const act = primaryFacility?.activities[0] ?? {
      electricityMwh: 0,
      naturalGasSm3: 0,
      dieselLitre: 0,
      processTco2: 0,
      renewableMwh: 0,
    };

    const facilityEmissions = computeFacilityEmissions(
      {
        electricityMwh: act.electricityMwh,
        naturalGasSm3: act.naturalGasSm3,
        dieselLitre: act.dieselLitre,
        processTco2: act.processTco2,
      },
      DEFAULT_FACTORS,
    );

    let totalNetCbamEur = 0;
    let totalSavingsEur = 0;
    let totalEmbeddedTco2 = 0;
    let totalScope3Precursor = 0;

    const productMetrics = products.map((p) => {
      const see = computeProductSee(facilityEmissions, {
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
        euEtsPriceEur: defaultScenario.euEtsPriceEur,
        trEtsPriceEur: defaultScenario.trEtsPriceEur,
        trFreeAllocationShare: defaultScenario.trFreeAllocationShare,
        year: defaultScenario.year,
      });

      totalNetCbamEur += cost.netCbamCostEur;
      totalSavingsEur += cost.savingsVsDefaultEur;
      totalEmbeddedTco2 += cost.embeddedTco2;
      totalScope3Precursor += see.precursorSeeTco2PerT * p.annualProductionT;

      return {
        id: p.id,
        sku: p.sku,
        nameTr: p.nameTr,
        nameEn: p.nameEn,
        cnCode: p.cnCode,
        gtin: p.gtin,
        sector: p.sector,
        annualProductionT: p.annualProductionT,
        annualEuExportT: p.annualEuExportT,
        allocationShare: p.allocationShare,
        recycledContentPct: p.recycledContentPct,
        bom: p.bom,
        see,
        cost,
      };
    });

    const tsrs2 = computeTsrs2Summary({
      periodYear: defaultScenario.year,
      facilityEmissions,
      scope3PrecursorTco2: totalScope3Precursor,
      renewableElectricityMwh: act.renewableMwh,
      totalElectricityMwh: act.electricityMwh,
      netCarbonCostRiskEur: totalNetCbamEur,
      savingsVsDefaultEur: totalSavingsEur,
    });

    const pendingReviewCount = invoices.reduce(
      (sum, inv) => sum + inv.lines.filter((l) => l.reviewStatus === "PENDING_REVIEW").length,
      0,
    );

    const totalExportT = products.reduce((s, p) => s + p.annualEuExportT, 0);
    const taxSuite = await getConsolidatedTaxSuite({
      tenantId,
      sector: ctx.tenant.sector,
      isBistListed: ctx.tenant.isBistListed,
      totalExportT,
    });

    return NextResponse.json({
      session: ctx,
      kpis: {
        totalNetCbamEur: Number(totalNetCbamEur.toFixed(2)),
        totalSavingsEur: Number(totalSavingsEur.toFixed(2)),
        totalEmbeddedTco2: Number(totalEmbeddedTco2.toFixed(2)),
        pendingReviewCount,
        publishedDppCount: passports.filter((d) => d.status === "PUBLISHED").length,
        openFindingsCount: findings.filter((f) => f.status === "OPEN").length,
        auditLogCount: auditCount,
      },
      taxSuite,
      facilities,
      facilityEmissions,
      products: productMetrics,
      suppliers,
      invoices,
      scenarios,
      passports,
      tsrs2,
      engagements,
      findings,
      recentAudits,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
