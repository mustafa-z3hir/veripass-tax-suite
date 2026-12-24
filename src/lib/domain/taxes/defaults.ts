import { prisma } from "@/lib/db";
import { computeGekapAndEuPlasticTax } from "./gekap-plastic";
import { assessEudrCompliance } from "./eudr";
import { computeTradeAndExciseTaxes } from "./trade-excise";
import { computeCorporateAndPillar2 } from "./corporate-pillar2";
import { computeIncentivesAndRd } from "./incentives-rd";
import { computeStampKkdfDhv } from "./stamp-digital-kkdf";
import { computeWithholdingAndTp } from "./withholding-tp";
import { computeFactoryPayrollAndSgk } from "./payroll-sgk";
import { computeFacilityPropertyAndMtv } from "./facility-property-mtv";
import { computeInflationAndDepreciation } from "./inflation-depreciation";

export async function getConsolidatedTaxSuite(params: {
  tenantId: string;
  sector: string;
  isBistListed: boolean;
  totalExportT: number;
}) {
  const { tenantId, sector, isBistListed, totalExportT } = params;

  const taxRuns = await prisma.calculationRun.findMany({
    where: {
      tenantId,
      kind: {
        in: [
          "GEKAP_PLASTIC",
          "EUDR_RISK",
          "TRADE_EXCISE_VAT",
          "CORPORATE_PILLAR2",
          "INCENTIVES_RD",
          "STAMP_KKDF_DHV",
          "WITHHOLDING_TP",
          "PAYROLL_SGK",
          "FACILITY_PROPERTY_MTV",
          "INFLATION_DEPRECIATION",
        ],
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const latestByKind = new Map<string, unknown>();
  for (const run of taxRuns) {
    if (!latestByKind.has(run.kind)) {
      latestByKind.set(run.kind, run.outputs);
    }
  }

  const pick = <T,>(kind: string, fallback: () => T): T =>
    (latestByKind.get(kind) as T | undefined) ?? fallback();

  return {
    gekapPlastic: pick("GEKAP_PLASTIC", () =>
      computeGekapAndEuPlasticTax({
        eurTryRate: 38,
        items: [
          {
            material: "PLASTIC_PACKAGING",
            domesticKg: Math.round(totalExportT * 1.4),
            exportedToEuKg: Math.round(totalExportT * 2.2),
            recycledContentShare: 0.35,
          },
          {
            material: "WOOD_PALLET",
            domesticKg: Math.round(totalExportT * 3.0),
            exportedToEuKg: Math.round(totalExportT * 4.5),
          },
          {
            material: "PAPER_CARDBOARD",
            domesticKg: Math.round(totalExportT * 0.9),
            exportedToEuKg: Math.round(totalExportT * 1.1),
          },
        ],
      }),
    ),
    eudr: pick("EUDR_RISK", () =>
      assessEudrCompliance({
        commodity: sector === "TEXTILE" ? "WOOD_PAPER" : "RUBBER",
        cnCode: sector === "TEXTILE" ? "48191000" : "40169300",
        euExportValueEur: Math.round(totalExportT * 750),
        annualEuTurnoverEur: Math.round(totalExportT * 1200),
        hasGeolocationPolygon: true,
        deforestationFreeVerified: sector === "TEXTILE",
        hasDdsReference: true,
      }),
    ),
    tradeExcise: pick("TRADE_EXCISE_VAT", () =>
      computeTradeAndExciseTaxes({
        exportValueEur: Math.round(totalExportT * 750),
        eurTryRate: 38,
        incurredVatTry: Math.round(totalExportT * 750 * 38 * 0.14),
        vatRate: 0.2,
        exciseTaxPaidTry: sector === "TEXTILE" ? 420_000 : 1_850_000,
        hasOriginCertificate: true,
        mfnCustomsDutyRate: sector === "TEXTILE" ? 0.12 : 0.065,
      }),
    ),
    corporatePillar2: pick("CORPORATE_PILLAR2", () =>
      computeCorporateAndPillar2({
        commercialProfitTry: sector === "TEXTILE" ? 42_000_000 : 120_000_000,
        exportRevenueShare: sector === "TEXTILE" ? 0.85 : 0.65,
        manufacturingShare: sector === "TEXTILE" ? 0.15 : 0.35,
        exemptionsAndDeductionsTry: sector === "TEXTILE" ? 8_000_000 : 28_000_000,
        isPillar2InScope: isBistListed,
        eurTryRate: 38,
      }),
    ),
    incentivesRd: pick("INCENTIVES_RD", () =>
      computeIncentivesAndRd({
        rdSpendTry: sector === "TEXTILE" ? 3_500_000 : 14_000_000,
        prevYearRdSpendTry: sector === "TEXTILE" ? 2_200_000 : 9_500_000,
        rdPayrollTry: sector === "TEXTILE" ? 2_800_000 : 11_000_000,
        payrollWithholdingSupportRate: 0.9,
        incentiveCapexTry: sector === "TEXTILE" ? 8_000_000 : 25_000_000,
        investmentContributionRate: 0.3,
        corporateTaxRate: 0.25,
        eurTryRate: 38,
      }),
    ),
    stampKkdfDhv: pick("STAMP_KKDF_DHV", () =>
      computeStampKkdfDhv({
        domesticContractValueTry: 12_000_000,
        exportContractValueTry: Math.round(totalExportT * 750 * 38),
        deferredImportTry: 6_500_000,
        bankFinanceCostTry: 3_200_000,
        digitalServiceRevenueTry: 0,
        eurTryRate: 38,
      }),
    ),
    withholdingTp: pick("WITHHOLDING_TP", () =>
      computeWithholdingAndTp({
        crossBorderNetPaymentEur: 140_000,
        localWithholdingRate: 0.2,
        treatyWithholdingRate: 0.1,
        hasResidenceCertificate: true,
        relatedPartySalesEur: 2_500_000,
        armLengthDeviationRate: 0.04,
        eurTryRate: 38,
      }),
    ),
    payrollSgk: pick("PAYROLL_SGK", () =>
      computeFactoryPayrollAndSgk({
        employeeCount: sector === "TEXTILE" ? 180 : 240,
        avgMonthlyGrossTry: sector === "TEXTILE" ? 36_000 : 48_000,
        has5PointSgkDiscount: true,
        eurTryRate: 38,
      }),
    ),
    facilityPropertyMtv: pick("FACILITY_PROPERTY_MTV", () =>
      computeFacilityPropertyAndMtv({
        buildingTaxValueTry: sector === "TEXTILE" ? 55_000_000 : 95_000_000,
        landTaxValueTry: sector === "TEXTILE" ? 18_000_000 : 32_000_000,
        isMetropolitan: true,
        isInOsb: true,
        annualSanitationTaxTry: 42_000,
        passengerCarCount: 12,
        commercialFleetCount: 8,
        passengerVehicleExpenseTry: 2_600_000,
        eurTryRate: 38,
      }),
    ),
    inflationDepreciation: pick("INFLATION_DEPRECIATION", () =>
      computeInflationAndDepreciation({
        nonMonetaryAssetsTry: sector === "TEXTILE" ? 95_000_000 : 210_000_000,
        equityTry: sector === "TEXTILE" ? 65_000_000 : 145_000_000,
        yiUfeRate: 0.34,
        depreciableMachineryTry: sector === "TEXTILE" ? 18_000_000 : 42_000_000,
        usefulLifeYears: 5,
        corporateTaxRate: 0.25,
        eurTryRate: 38,
      }),
    ),
  };
}
