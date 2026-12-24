import { describe, expect, it } from "vitest";
import {
  computeCbamCost,
  computeFacilityEmissions,
  computeProductSee,
  massAllocationShares,
} from "@/lib/domain/cbam";
import { buildCbamExportJson, buildCbamExportXml } from "@/lib/domain/cbam-xml";
import { DEFAULT_FACTORS, cbamObligationShare, isCbamGoods } from "@/lib/domain/factors";
import { computeTsrs2Summary } from "@/lib/domain/tsrs";

describe("Deterministik CBAM + TR-ETS Madde 9 Hesaplama Motoru", () => {
  it("tesis Scope 1 ve Scope 2 emisyonlarını doğru hesaplar", () => {
    const res = computeFacilityEmissions(
      {
        electricityMwh: 1000,
        naturalGasSm3: 100_000,
        dieselLitre: 10_000,
        processTco2: 500,
      },
      DEFAULT_FACTORS,
    );
    // 100_000 * 0.00193 = 193; 10_000 * 0.00268 = 26.8; process = 500 -> 719.8
    expect(res.directTco2).toBe(719.8);
    // 1000 * 0.44 = 440
    expect(res.indirectTco2).toBe(440);
    expect(res.factorVersion).toBe(DEFAULT_FACTORS.version);
  });

  it("negatif faaliyet verisini reddeder", () => {
    expect(() =>
      computeFacilityEmissions({
        electricityMwh: -1,
        naturalGasSm3: 0,
        dieselLitre: 0,
        processTco2: 0,
      }),
    ).toThrow();
  });

  it("ürün SEE (doğrudan + dolaylı + öncül) toplamını hesaplar", () => {
    const fac = computeFacilityEmissions({
      electricityMwh: 1000,
      naturalGasSm3: 100_000,
      dieselLitre: 0,
      processTco2: 0,
    });
    const see = computeProductSee(fac, {
      allocationShare: 0.5,
      productionTonnes: 1000,
      precursors: [{ name: "Slab", tonnesPerTonneProduct: 1.05, seeTco2PerT: 1.2 }],
    });
    // direct = 193 * 0.5 / 1000 = 0.0965
    // indirect = 440 * 0.5 / 1000 = 0.22
    // precursor = 1.05 * 1.2 = 1.26
    expect(see.directSeeTco2PerT).toBe(0.0965);
    expect(see.indirectSeeTco2PerT).toBe(0.22);
    expect(see.precursorSeeTco2PerT).toBe(1.26);
    expect(see.totalSeeTco2PerT).toBe(1.5765);
  });

  it("TR-ETS Madde 9 mahsubunu ve AB varsayılan değer tasarrufunu hesaplar", () => {
    const cost = computeCbamCost({
      cnCode: "72083900",
      exportedTonnes: 1000,
      actualSeeTco2PerT: 1.5,
      euEtsPriceEur: 85,
      trEtsPriceEur: 25,
      trFreeAllocationShare: 0,
      year: 2026,
    });
    // 2026 obligationShare = 0.025
    // embedded = 1500, obligated = 37.5
    // gross = 37.5 * 85 = 3187.5
    // deduction = 37.5 * 25 = 937.5
    // net = 2250
    expect(cost.obligationShare).toBe(0.025);
    expect(cost.embeddedTco2).toBe(1500);
    expect(cost.obligatedTco2).toBe(37.5);
    expect(cost.grossCbamCostEur).toBe(3187.5);
    expect(cost.article9DeductionEur).toBe(937.5);
    expect(cost.netCbamCostEur).toBe(2250);
    // Default 7208 = 2.3 * 1.2 = 2.76 -> 1000 * 2.76 * 0.025 * 85 = 5865
    expect(cost.defaultScenario.defaultSeeTco2PerT).toBe(2.76);
    expect(cost.defaultScenario.netCbamCostEur).toBe(5865);
    expect(cost.savingsVsDefaultEur).toBe(3615);
  });

  it("TR-ETS fiyatı AB ETS fiyatını aşsa bile net maliyet negatif olmaz", () => {
    const cost = computeCbamCost({
      cnCode: "7208",
      exportedTonnes: 100,
      actualSeeTco2PerT: 1.0,
      euEtsPriceEur: 50,
      trEtsPriceEur: 80,
      trFreeAllocationShare: 0,
      year: 2034,
    });
    expect(cost.netCbamCostEur).toBe(0);
    expect(cost.article9DeductionEur).toBe(cost.grossCbamCostEur);
  });

  it("yıllara göre CBAM yükümlülük payını ve kütle tahsisini doğru döndürür", () => {
    expect(cbamObligationShare(2025)).toBe(0);
    expect(cbamObligationShare(2026)).toBe(0.025);
    expect(cbamObligationShare(2034)).toBe(1);
    expect(isCbamGoods("72083900")).toBe(true);
    expect(isCbamGoods("62034231")).toBe(false);

    const shares = massAllocationShares([
      { id: "a", tonnes: 750 },
      { id: "b", tonnes: 250 },
    ]);
    expect(shares.a).toBe(0.75);
    expect(shares.b).toBe(0.25);
  });

  it("CBAM XML ve TSRS 2 çıktıları üretir", () => {
    const fac = computeFacilityEmissions({
      electricityMwh: 500,
      naturalGasSm3: 10_000,
      dieselLitre: 0,
      processTco2: 100,
    });
    const see = computeProductSee(fac, {
      allocationShare: 1,
      productionTonnes: 200,
      precursors: [],
    });
    const cost = computeCbamCost({
      cnCode: "72083900",
      exportedTonnes: 100,
      actualSeeTco2PerT: see.totalSeeTco2PerT,
      euEtsPriceEur: 85,
      trEtsPriceEur: 25,
      trFreeAllocationShare: 0,
      year: 2026,
    });

    const xml = buildCbamExportXml({
      reportingYear: 2026,
      declarantName: "Test A.Ş.",
      declarantVkn: "1234567890",
      declarantCountry: "TR",
      euEtsPriceEur: 85,
      trEtsPriceEur: 25,
      trFreeAllocationShare: 0,
      engineVersion: "v1",
      factorVersion: fac.factorVersion,
      generatedAtIso: "2026-04-10T10:00:00.000Z",
      products: [
        {
          sku: "SKU-1",
          nameEn: "Steel Coil",
          cnCode: "72083900",
          installationId: "INST-1",
          unLocode: "TRGEB",
          country: "TR",
          annualProductionTonnes: 200,
          exportedToEuTonnes: 100,
          see,
          cost,
        },
      ],
    });
    expect(xml).toContain("<CBAMCommunicationReport");
    expect(xml).toContain("<CNCode>72083900</CNCode>");

    const json = buildCbamExportJson({
      reportingYear: 2026,
      declarantName: "Test A.Ş.",
      declarantVkn: "1234567890",
      declarantCountry: "TR",
      euEtsPriceEur: 85,
      trEtsPriceEur: 25,
      trFreeAllocationShare: 0,
      engineVersion: "v1",
      factorVersion: fac.factorVersion,
      generatedAtIso: "2026-04-10T10:00:00.000Z",
      products: [],
    });
    expect(json.totals.netCbamCostEur).toBe(0);

    const tsrs = computeTsrs2Summary({
      periodYear: 2026,
      facilityEmissions: fac,
      scope3PrecursorTco2: 300,
      renewableElectricityMwh: 250,
      totalElectricityMwh: 500,
      netCarbonCostRiskEur: cost.netCbamCostEur,
      savingsVsDefaultEur: cost.savingsVsDefaultEur,
    });
    expect(tsrs.renewableElectricitySharePct).toBe(50);
    expect(tsrs.totalGhgTco2e).toBeGreaterThan(0);
  });
});
