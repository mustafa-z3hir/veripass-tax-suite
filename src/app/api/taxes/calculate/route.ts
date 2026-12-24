import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { payloadHash } from "@/lib/audit/ledger";
import { computeGekapAndEuPlasticTax } from "@/lib/domain/taxes/gekap-plastic";
import { assessEudrCompliance } from "@/lib/domain/taxes/eudr";
import { computeTradeAndExciseTaxes } from "@/lib/domain/taxes/trade-excise";
import { computeCorporateAndPillar2 } from "@/lib/domain/taxes/corporate-pillar2";
import { computeIncentivesAndRd } from "@/lib/domain/taxes/incentives-rd";
import { computeStampKkdfDhv } from "@/lib/domain/taxes/stamp-digital-kkdf";
import { computeWithholdingAndTp } from "@/lib/domain/taxes/withholding-tp";
import { computeFactoryPayrollAndSgk } from "@/lib/domain/taxes/payroll-sgk";
import { computeFacilityPropertyAndMtv } from "@/lib/domain/taxes/facility-property-mtv";
import { computeInflationAndDepreciation } from "@/lib/domain/taxes/inflation-depreciation";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

const TaxCalcSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("GEKAP_PLASTIC"),
    eurTryRate: z.number().positive(),
    items: z
      .array(
        z.object({
          material: z.enum([
            "PLASTIC_PACKAGING",
            "METAL_PACKAGING",
            "GLASS_PACKAGING",
            "PAPER_CARDBOARD",
            "WOOD_PALLET",
          ]),
          domesticKg: z.number().min(0),
          exportedToEuKg: z.number().min(0),
          recycledContentShare: z.number().min(0).max(1).optional(),
        }),
      )
      .min(1),
  }),
  z.object({
    kind: z.literal("EUDR_RISK"),
    commodity: z.enum([
      "WOOD_PAPER",
      "RUBBER",
      "CATTLE_LEATHER",
      "PALM_OIL",
      "SOY",
      "COCOA_COFFEE",
    ]),
    cnCode: z.string().min(4).max(12),
    euExportValueEur: z.number().min(0),
    annualEuTurnoverEur: z.number().min(0),
    hasGeolocationPolygon: z.boolean(),
    deforestationFreeVerified: z.boolean(),
    hasDdsReference: z.boolean(),
  }),
  z.object({
    kind: z.literal("TRADE_EXCISE_VAT"),
    exportValueEur: z.number().min(0),
    eurTryRate: z.number().positive(),
    incurredVatTry: z.number().min(0),
    vatRate: z.number().min(0).max(0.3),
    exciseTaxPaidTry: z.number().min(0),
    hasOriginCertificate: z.boolean(),
    mfnCustomsDutyRate: z.number().min(0).max(0.5),
  }),
  z.object({
    kind: z.literal("CORPORATE_PILLAR2"),
    commercialProfitTry: z.number().min(0),
    exportRevenueShare: z.number().min(0).max(1),
    manufacturingShare: z.number().min(0).max(1),
    exemptionsAndDeductionsTry: z.number().min(0),
    isPillar2InScope: z.boolean(),
    eurTryRate: z.number().positive(),
  }),
  z.object({
    kind: z.literal("INCENTIVES_RD"),
    rdSpendTry: z.number().min(0),
    prevYearRdSpendTry: z.number().min(0),
    rdPayrollTry: z.number().min(0),
    payrollWithholdingSupportRate: z.number().min(0).max(1),
    incentiveCapexTry: z.number().min(0),
    investmentContributionRate: z.number().min(0).max(1),
    corporateTaxRate: z.number().min(0).max(0.5),
    eurTryRate: z.number().positive(),
  }),
  z.object({
    kind: z.literal("STAMP_KKDF_DHV"),
    domesticContractValueTry: z.number().min(0),
    exportContractValueTry: z.number().min(0),
    deferredImportTry: z.number().min(0),
    bankFinanceCostTry: z.number().min(0),
    digitalServiceRevenueTry: z.number().min(0),
    eurTryRate: z.number().positive(),
  }),
  z.object({
    kind: z.literal("WITHHOLDING_TP"),
    crossBorderNetPaymentEur: z.number().min(0),
    localWithholdingRate: z.number().min(0).max(0.5),
    treatyWithholdingRate: z.number().min(0).max(0.5),
    hasResidenceCertificate: z.boolean(),
    relatedPartySalesEur: z.number().min(0),
    armLengthDeviationRate: z.number().min(0).max(1),
    eurTryRate: z.number().positive(),
  }),
  z.object({
    kind: z.literal("PAYROLL_SGK"),
    employeeCount: z.number().int().min(0),
    avgMonthlyGrossTry: z.number().min(0),
    has5PointSgkDiscount: z.boolean(),
    eurTryRate: z.number().positive(),
  }),
  z.object({
    kind: z.literal("FACILITY_PROPERTY_MTV"),
    buildingTaxValueTry: z.number().min(0),
    landTaxValueTry: z.number().min(0),
    isMetropolitan: z.boolean(),
    isInOsb: z.boolean(),
    annualSanitationTaxTry: z.number().min(0),
    passengerCarCount: z.number().int().min(0),
    commercialFleetCount: z.number().int().min(0),
    passengerVehicleExpenseTry: z.number().min(0),
    eurTryRate: z.number().positive(),
  }),
  z.object({
    kind: z.literal("INFLATION_DEPRECIATION"),
    nonMonetaryAssetsTry: z.number().min(0),
    equityTry: z.number().min(0),
    yiUfeRate: z.number().min(0).max(5),
    depreciableMachineryTry: z.number().min(0),
    usefulLifeYears: z.number().min(1).max(50),
    corporateTaxRate: z.number().min(0).max(0.5),
    eurTryRate: z.number().positive(),
  }),
]);

export async function POST(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "CALCULATION_RUN");

    const body = TaxCalcSchema.parse(await req.json());

    let output: unknown;
    let engineVersion = "";

    if (body.kind === "GEKAP_PLASTIC") {
      const res = computeGekapAndEuPlasticTax({
        eurTryRate: body.eurTryRate,
        items: body.items,
      });
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "EUDR_RISK") {
      const res = assessEudrCompliance(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "TRADE_EXCISE_VAT") {
      const res = computeTradeAndExciseTaxes(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "CORPORATE_PILLAR2") {
      const res = computeCorporateAndPillar2(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "INCENTIVES_RD") {
      const res = computeIncentivesAndRd(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "STAMP_KKDF_DHV") {
      const res = computeStampKkdfDhv(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "WITHHOLDING_TP") {
      const res = computeWithholdingAndTp(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "PAYROLL_SGK") {
      const res = computeFactoryPayrollAndSgk(body);
      output = res;
      engineVersion = res.engineVersion;
    } else if (body.kind === "FACILITY_PROPERTY_MTV") {
      const res = computeFacilityPropertyAndMtv(body);
      output = res;
      engineVersion = res.engineVersion;
    } else {
      const res = computeInflationAndDepreciation(body);
      output = res;
      engineVersion = res.engineVersion;
    }

    const run = await prisma.$transaction(async (tx) => {
      const created = await tx.calculationRun.create({
        data: {
          tenantId: ctx.tenant.id,
          kind: body.kind,
          periodYear: 2026,
          engineVersion,
          factorVersion: "tax-rates-2026.12-v1",
          inputs: body as unknown as Prisma.InputJsonValue,
          outputs: output as Prisma.InputJsonValue,
          inputHash: payloadHash(body),
          outputHash: payloadHash(output),
          createdBy: ctx.user.id,
        },
      });

      await appendAuditLog(
        prisma,
        {
          tenantId: ctx.tenant.id,
          actorId: ctx.user.id,
          actorMode: ctx.mode,
          action: `TAX_CALCULATION.${body.kind}`,
          entityType: "CalculationRun",
          entityId: created.id,
          payload: {
            kind: body.kind,
            engineVersion,
            outputHash: created.outputHash,
          },
        },
        { tx },
      );

      return created;
    });

    return NextResponse.json({ runId: run.id, kind: body.kind, result: output });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 400 },
    );
  }
}
