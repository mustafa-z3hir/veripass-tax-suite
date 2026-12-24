import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { payloadHash } from "@/lib/audit/ledger";
import {
  computeCbamCost,
  computeFacilityEmissions,
  computeProductSee,
} from "@/lib/domain/cbam";
import { DEFAULT_FACTORS } from "@/lib/domain/factors";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const ENGINE_VERSION = "cbam-engine-2026.12-v1";

const CalcSchema = z.object({
  year: z.number().int().min(2026).max(2040).default(2026),
  euEtsPriceEur: z.number().min(0).max(500).default(85),
  trEtsPriceEur: z.number().min(0).max(500).default(25),
  trFreeAllocationShare: z.number().min(0).max(1).default(0),
  includeIndirect: z.boolean().default(false),
  persist: z.boolean().default(true),
});

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    const body = CalcSchema.parse(await req.json());

    // Simülasyon okumaya izin verir; kalıcı CalculationRun yazmak Mod A gerektirir
    if (body.persist) {
      assertCan(ctx.mode, "CALCULATION_RUN");
    } else {
      assertCan(ctx.mode, "DATA_READ");
    }

    const facility = await prisma.facility.findFirst({
      where: { tenantId: ctx.tenant.id },
      include: { activities: { orderBy: { periodYear: "desc" } } },
    });
    if (!facility || !facility.activities[0]) {
      return NextResponse.json({ error: "Tesis faaliyet verisi bulunamadı." }, { status: 404 });
    }

    const act = facility.activities[0];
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

    const results = [];
    for (const p of products) {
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
        euEtsPriceEur: body.euEtsPriceEur,
        trEtsPriceEur: body.trEtsPriceEur,
        trFreeAllocationShare: body.trFreeAllocationShare,
        year: body.year,
        includeIndirect: body.includeIndirect,
        indirectSeeTco2PerT: see.indirectSeeTco2PerT,
      });

      if (body.persist) {
        const inputs = { ...body, sku: p.sku, cnCode: p.cnCode };
        const outputs = { see, cost };
        const run = await prisma.calculationRun.create({
          data: {
            tenantId: ctx.tenant.id,
            kind: "CBAM_COST",
            productId: p.id,
            facilityId: facility.id,
            periodYear: body.year,
            engineVersion: ENGINE_VERSION,
            factorVersion: DEFAULT_FACTORS.version,
            inputs: inputs as unknown as Prisma.InputJsonValue,
            outputs: outputs as unknown as Prisma.InputJsonValue,
            inputHash: payloadHash(inputs),
            outputHash: payloadHash(outputs),
            createdBy: ctx.user.id,
          },
        });
        await appendAuditLog(prisma, {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: "CALCULATION.CBAM_COST",
          entityType: "CalculationRun",
          entityId: run.id,
          payload: {
            sku: p.sku,
            year: body.year,
            euEtsPriceEur: body.euEtsPriceEur,
            trEtsPriceEur: body.trEtsPriceEur,
            netCbamCostEur: cost.netCbamCostEur,
            savingsVsDefaultEur: cost.savingsVsDefaultEur,
          },
        });
      }

      results.push({
        productId: p.id,
        sku: p.sku,
        nameTr: p.nameTr,
        nameEn: p.nameEn,
        cnCode: p.cnCode,
        exportedTonnes: p.annualEuExportT,
        see,
        cost,
      });
    }

    const totals = results.reduce(
      (acc, r) => ({
        grossCbamCostEur: Number((acc.grossCbamCostEur + r.cost.grossCbamCostEur).toFixed(2)),
        article9DeductionEur: Number(
          (acc.article9DeductionEur + r.cost.article9DeductionEur).toFixed(2),
        ),
        netCbamCostEur: Number((acc.netCbamCostEur + r.cost.netCbamCostEur).toFixed(2)),
        defaultNetEur: Number(
          (acc.defaultNetEur + r.cost.defaultScenario.netCbamCostEur).toFixed(2),
        ),
        savingsVsDefaultEur: Number(
          (acc.savingsVsDefaultEur + r.cost.savingsVsDefaultEur).toFixed(2),
        ),
      }),
      {
        grossCbamCostEur: 0,
        article9DeductionEur: 0,
        netCbamCostEur: 0,
        defaultNetEur: 0,
        savingsVsDefaultEur: 0,
      },
    );

    return NextResponse.json({
      engineVersion: ENGINE_VERSION,
      factorVersion: DEFAULT_FACTORS.version,
      parameters: body,
      facilityEmissions: facEmissions,
      products: results,
      totals,
    });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
