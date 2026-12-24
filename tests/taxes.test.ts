import { describe, expect, it } from "vitest";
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
import { computeLateTaxPenalty } from "@/lib/domain/taxes/compliance-calendar";

describe("Ek Vergi & Uyum Motorları (GEKAP, AB Plastik, EUDR, KDV/ÖTV/Gümrük)", () => {
  it("GEKAP (TRY) ve AB Plastik Ambalaj Vergisini (0.80 EUR/kg) doğru hesaplar", () => {
    const res = computeGekapAndEuPlasticTax({
      eurTryRate: 38,
      items: [
        {
          material: "PLASTIC_PACKAGING",
          domesticKg: 10_000,
          exportedToEuKg: 25_000,
          recycledContentShare: 0.4,
        },
        {
          material: "WOOD_PALLET",
          domesticKg: 40_000,
          exportedToEuKg: 15_000,
        },
      ],
    });
    // Plastic GEKAP = 10_000 * 2.2 = 22_000 TRY
    // Wood GEKAP = 40_000 * 0.45 = 18_000 TRY -> total 40_000 TRY
    expect(res.totalGekapTry).toBe(40_000);
    // EU Plastic gross = 25_000 * 0.80 = 20_000 EUR, 40% recycled -> net 12_000 EUR, savings 8_000 EUR
    expect(res.totalEuPlasticTaxEur).toBe(12_000);
    expect(res.totalRecycledSavingsEur).toBe(8_000);
  });

  it("EUDR tam uyumlu ve eksik kontrollü sevkiyatları doğru değerlendirir", () => {
    const ok = assessEudrCompliance({
      commodity: "WOOD_PAPER",
      cnCode: "44152020",
      euExportValueEur: 500_000,
      annualEuTurnoverEur: 10_000_000,
      hasGeolocationPolygon: true,
      deforestationFreeVerified: true,
      hasDdsReference: true,
    });
    expect(ok.status).toBe("COMPLIANT");
    expect(ok.complianceScorePct).toBe(100);
    expect(ok.estimatedExposureEur).toBe(0);

    const risky = assessEudrCompliance({
      commodity: "RUBBER",
      cnCode: "40169300",
      euExportValueEur: 200_000,
      annualEuTurnoverEur: 10_000_000,
      hasGeolocationPolygon: false,
      deforestationFreeVerified: false,
      hasDdsReference: true,
    });
    expect(risky.status).toBe("HIGH_PENALTY_RISK");
    expect(risky.maxStatutoryPenaltyEur).toBe(400_000);
    expect(risky.estimatedExposureEur).toBe(150_000);
    expect(risky.missingControls).toHaveLength(2);
  });

  it("İhracat KDV İadesi, ÖTV İstisnası ve A.TR Gümrük Vergisi tasarrufunu hesaplar", () => {
    const res = computeTradeAndExciseTaxes({
      exportValueEur: 1_000_000,
      eurTryRate: 38,
      incurredVatTry: 5_700_000,
      vatRate: 0.2,
      exciseTaxPaidTry: 1_900_000,
      hasOriginCertificate: true,
      mfnCustomsDutyRate: 0.065,
    });
    // exportValueTry = 38_000_000, cap = 7_600_000 -> refundableVatTry = 5_700_000 (150_000 EUR)
    // excise = 1_900_000 TRY (50_000 EUR)
    // customs saved = 1_000_000 * 0.065 = 65_000 EUR
    expect(res.refundableVatTry).toBe(5_700_000);
    expect(res.refundableVatEur).toBe(150_000);
    expect(res.exciseExemptionEur).toBe(50_000);
    expect(res.customsDutySavedEur).toBe(65_000);
    expect(res.totalTaxBenefitEur).toBe(265_000);
  });

  it("Kurumlar Vergisi (%20/%24/%25), %10 Yerel Asgari Vergi ve OECD Pillar Two (%15) hesaplar", () => {
    const res = computeCorporateAndPillar2({
      commercialProfitTry: 100_000_000,
      exportRevenueShare: 0.6,
      manufacturingShare: 0.4,
      exemptionsAndDeductionsTry: 60_000_000,
      isPillar2InScope: true,
      eurTryRate: 38,
    });
    // taxable = 40M, weightedRate = 0.6*0.20 + 0.4*0.24 = 0.216 -> stdTax = 8.64M
    // domesticMin = 100M * 0.10 = 10M -> finalDomesticTax = 10M (ETR = %10)
    // Pillar2 Top-up = 100M * (0.15 - 0.10) = 5M TRY
    expect(res.taxableBaseTry).toBe(40_000_000);
    expect(res.effectiveStatutoryRatePct).toBe(21.6);
    expect(res.standardCorporateTaxTry).toBe(8_640_000);
    expect(res.finalDomesticTaxTry).toBe(10_000_000);
    expect(res.effectiveTaxRatePct).toBe(10);
    expect(res.pillar2TopUpTry).toBe(5_000_000);
  });

  it("Ar-Ge (5746), Teknopark (4691) ve Yatırım Teşvik kazancını hesaplar", () => {
    const res = computeIncentivesAndRd({
      rdSpendTry: 12_000_000,
      prevYearRdSpendTry: 8_000_000,
      rdPayrollTry: 10_000_000,
      payrollWithholdingSupportRate: 0.9,
      incentiveCapexTry: 20_000_000,
      investmentContributionRate: 0.3,
      corporateTaxRate: 0.25,
      eurTryRate: 38,
    });
    // rdBase = 12M, incremental = (12-8)*0.5 = 2M -> taxSaved = 14M * 0.25 = 3.5M
    // payroll = 10M * 0.18 * 0.90 = 1.62M, sgk = 10M * 0.155 * 0.5 = 0.775M
    // capex = 20M * 0.30 = 6M -> total = 11.895M TRY
    expect(res.rdIncrementalBonusTry).toBe(2_000_000);
    expect(res.rdCorporateTaxSavedTry).toBe(3_500_000);
    expect(res.investmentTaxCreditCapTry).toBe(6_000_000);
    expect(res.totalIncentiveBenefitTry).toBe(11_895_000);
  });

  it("Damga Vergisi, KKDF, BSMV ve Dijital Hizmet Vergisini hesaplar", () => {
    const res = computeStampKkdfDhv({
      domesticContractValueTry: 10_000_000,
      exportContractValueTry: 50_000_000,
      deferredImportTry: 5_000_000,
      bankFinanceCostTry: 2_000_000,
      digitalServiceRevenueTry: 4_000_000,
      eurTryRate: 38,
    });
    // stamp = 94_800, exportSaved = 474_000, kkdf = 300_000, bsmv = 100_000, dhv = 300_000
    expect(res.stampTaxPayableTry).toBe(94_800);
    expect(res.stampTaxExportExemptionSavedTry).toBe(474_000);
    expect(res.kkdfCostTry).toBe(300_000);
    expect(res.bsmvCostTry).toBe(100_000);
    expect(res.digitalServiceTaxTry).toBe(300_000);
    expect(res.totalTransactionTaxTry).toBe(794_800);
  });

  it("Yurt dışı Stopaj (ÇVÖA) tasarrufu ve Transfer Fiyatlandırması riskini hesaplar", () => {
    const res = computeWithholdingAndTp({
      crossBorderNetPaymentEur: 90_000,
      localWithholdingRate: 0.2,
      treatyWithholdingRate: 0.1,
      hasResidenceCertificate: true,
      relatedPartySalesEur: 2_000_000,
      armLengthDeviationRate: 0.05,
      eurTryRate: 38,
    });
    // localWht = 90k/0.8 - 90k = 22_500, treatyWht = 90k/0.9 - 90k = 10_000 -> savings = 12_500
    // tpDiff = 100_000 -> risk = 50_000
    expect(res.appliedWithholdingRatePct).toBe(10);
    expect(res.withholdingTaxEur).toBe(10_000);
    expect(res.treatySavingsEur).toBe(12_500);
    expect(res.tpDisguisedProfitEur).toBe(100_000);
    expect(res.tpTaxAndPenaltyRiskEur).toBe(50_000);
  });

  it("Fabrika Bordro, Gelir Vergisi dilimleri ve 5 puan SGK indirimini hesaplar", () => {
    const res = computeFactoryPayrollAndSgk({
      employeeCount: 100,
      avgMonthlyGrossTry: 40_000,
      has5PointSgkDiscount: true,
      eurTryRate: 38,
    });
    // annualGross = 40_000 * 12 * 100 = 48_000_000 TRY
    // grossEmployerSgk = 48M * 0.225 = 10_800_000 TRY
    // 5 point discount = 48M * 0.05 = 2_400_000 TRY
    expect(res.annualGrossPayrollTry).toBe(48_000_000);
    expect(res.grossEmployerSgkTry).toBe(10_800_000);
    expect(res.fivePointDiscountSavedTry).toBe(2_400_000);
    expect(res.totalAnnualEmployerCostTry).toBe(56_400_000);
  });

  it("Fabrika Emlak (OSB muafiyeti), ÇTV, Filo MTV ve %30 KKEG vergisini hesaplar", () => {
    const res = computeFacilityPropertyAndMtv({
      buildingTaxValueTry: 80_000_000,
      landTaxValueTry: 20_000_000,
      isMetropolitan: true,
      isInOsb: true,
      annualSanitationTaxTry: 35_000,
      passengerCarCount: 10,
      commercialFleetCount: 5,
      passengerVehicleExpenseTry: 2_000_000,
      eurTryRate: 38,
    });
    // OSB building exempt -> saved = 80M * 0.002 * 2 = 320_000 TRY
    // land = 20M * 0.003 * 2 = 120_000 TRY
    // fleetMtv = 10*14_500 + 5*22_000 = 255_000 TRY
    // kkeg = 2M * 0.30 = 600_000 -> tax impact = 150_000 TRY
    expect(res.buildingPropertyTaxTry).toBe(0);
    expect(res.osbExemptionSavedTry).toBe(320_000);
    expect(res.landPropertyTaxTry).toBe(120_000);
    expect(res.fleetMtvTry).toBe(255_000);
    expect(res.kkegCorporateTaxImpactTry).toBe(150_000);
  });

  it("VUK Mük. 298 Enflasyon Düzeltmesi ve Hızlandırılmış Amortisman kalkanını hesaplar", () => {
    const res = computeInflationAndDepreciation({
      nonMonetaryAssetsTry: 100_000_000,
      equityTry: 70_000_000,
      yiUfeRate: 0.3,
      depreciableMachineryTry: 20_000_000,
      usefulLifeYears: 5,
      corporateTaxRate: 0.25,
      eurTryRate: 38,
    });
    // assetAdj = 30M, equityAdj = 21M -> net = +9M TRY -> taxImpact = 2.25M TRY
    // normalDep = 20M * 0.20 = 4M, acceleratedDep = 20M * 0.40 = 8M -> shield = 4M * 0.25 = 1M TRY
    expect(res.netInflationProfitOrLossTry).toBe(9_000_000);
    expect(res.inflationTaxImpactTry).toBe(2_250_000);
    expect(res.normalAnnualDepreciationTry).toBe(4_000_000);
    expect(res.acceleratedFirstYearDepreciationTry).toBe(8_000_000);
    expect(res.acceleratedTaxShieldGainTry).toBe(1_000_000);
  });

  it("6183 Gecikme Zammı ve VUK 371 Pişmanlık tasarrufunu hesaplar", () => {
    const res = computeLateTaxPenalty({
      principalTaxTry: 1_000_000,
      daysLate: 30,
      monthlyInterestRate: 0.045,
      useVoluntaryDisclosureVuk371: true,
    });
    expect(res.lateInterestTry).toBe(45_000);
    expect(res.taxLossPenaltyTry).toBe(0);
    expect(res.penaltySavedByVuk371Try).toBe(1_000_000);
    expect(res.totalPayableWithDelayTry).toBe(1_045_000);
  });
});
