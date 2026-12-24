/**
 * KGK TSRS 1-2 / IFRS S1-S2 Sürdürülebilirlik Metrikleri — Deterministik Toplayıcı.
 */
import type { FacilityEmissions } from "./cbam";

export interface Tsrs2Input {
  periodYear: number;
  facilityEmissions: FacilityEmissions;
  /** Öncül maddelerden (Scope 3 Kategori 1) gelen toplam tCO2e */
  scope3PrecursorTco2: number;
  /** Yenilenebilir elektrik (YEK-G) MWh */
  renewableElectricityMwh: number;
  totalElectricityMwh: number;
  /** Net CBAM karbon maliyeti riski (EUR) */
  netCarbonCostRiskEur: number;
  /** Varsayılan değer yerine gerçek veri ile sağlanan tasarruf (EUR) */
  savingsVsDefaultEur: number;
}

export interface Tsrs2Summary {
  periodYear: number;
  scope1Tco2e: number;
  scope2LocationBasedTco2e: number;
  scope3Category1Tco2e: number;
  totalGhgTco2e: number;
  renewableElectricitySharePct: number;
  financialRisk: {
    netCarbonCostRiskEur: number;
    savingsVsDefaultEur: number;
  };
  factorVersion: string;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeTsrs2Summary(input: Tsrs2Input): Tsrs2Summary {
  const scope1 = input.facilityEmissions.directTco2;
  const scope2 = input.facilityEmissions.indirectTco2;
  const scope3 = Math.max(0, input.scope3PrecursorTco2);
  const total = scope1 + scope2 + scope3;
  const renewablePct =
    input.totalElectricityMwh > 0
      ? Math.min(100, (input.renewableElectricityMwh / input.totalElectricityMwh) * 100)
      : 0;

  return {
    periodYear: input.periodYear,
    scope1Tco2e: r(scope1, 4),
    scope2LocationBasedTco2e: r(scope2, 4),
    scope3Category1Tco2e: r(scope3, 4),
    totalGhgTco2e: r(total, 4),
    renewableElectricitySharePct: r(renewablePct, 2),
    financialRisk: {
      netCarbonCostRiskEur: r(input.netCarbonCostRiskEur, 2),
      savingsVsDefaultEur: r(input.savingsVsDefaultEur, 2),
    },
    factorVersion: input.facilityEmissions.factorVersion,
  };
}
