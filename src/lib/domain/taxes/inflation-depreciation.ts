/**
 * Deterministik VUK Mükerrer 298 Enflasyon Düzeltmesi &
 * Amortisman Vergi Kalkanı (Normal vs. Azalan Bakiyeler) Motoru.
 */

export const INFLATION_DEPRECIATION_VERSION = "vuk298-depreciation-2026.12-v1";

export interface InflationDepreciationInput {
  /** Parasal olmayan aktifler: Makine, Tesis, Stok vb. (TRY) */
  nonMonetaryAssetsTry: number;
  /** Özsermaye toplamı (TRY) */
  equityTry: number;
  /** Dönem Yİ-ÜFE / enflasyon düzeltme artış oranı (ör. 0.36 = %36) */
  yiUfeRate: number;
  /** Yeni alınan / düzeltilmiş makine-teçhizat bedeli (TRY) */
  depreciableMachineryTry: number;
  /** Faydalı ömür (yıl, ör. 5 veya 10) */
  usefulLifeYears: number;
  /** Kurumlar vergisi oranı (ör. 0.25) */
  corporateTaxRate: number;
  eurTryRate: number;
}

export interface InflationDepreciationResult {
  engineVersion: string;
  assetInflationAdjustmentTry: number;
  equityInflationAdjustmentTry: number;
  /** Pozitifse Enflasyon Kârı (vergi matrahını artırır), negatifse Enflasyon Zararı (matrahı azaltır) */
  netInflationProfitOrLossTry: number;
  inflationTaxImpactTry: number;
  normalAnnualDepreciationTry: number;
  /** Azalan Bakiyeler (Hızlandırılmış Amortisman — 2x oran, ilk yıl) */
  acceleratedFirstYearDepreciationTry: number;
  /** İlk yıl hızlandırılmış amortisman sayesinde sağlanan KVK vergi kalkanı avantajı (TRY) */
  acceleratedTaxShieldGainTry: number;
  acceleratedTaxShieldGainEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeInflationAndDepreciation(
  input: InflationDepreciationInput,
): InflationDepreciationResult {
  if (
    input.nonMonetaryAssetsTry < 0 ||
    input.equityTry < 0 ||
    input.yiUfeRate < 0 ||
    input.depreciableMachineryTry < 0 ||
    !(input.usefulLifeYears >= 1) ||
    !(input.eurTryRate > 0)
  ) {
    throw new Error("Enflasyon düzeltmesi ve amortisman girdileri geçersiz");
  }

  const assetAdj = input.nonMonetaryAssetsTry * input.yiUfeRate;
  const equityAdj = input.equityTry * input.yiUfeRate;
  // Aktif düzeltmesi > Özsermaye düzeltmesi ise Enflasyon Düzeltmesi Kârı doğar
  const netProfitOrLoss = assetAdj - equityAdj;
  const inflationTaxImpact = netProfitOrLoss * input.corporateTaxRate;

  const normalRate = 1 / input.usefulLifeYears;
  const acceleratedRate = Math.min(0.5, normalRate * 2); // VUK Mük. 315 azami %50 sınırı

  const normalDep = input.depreciableMachineryTry * normalRate;
  const acceleratedDep = input.depreciableMachineryTry * acceleratedRate;
  const shieldGain = Math.max(0, (acceleratedDep - normalDep) * input.corporateTaxRate);

  return {
    engineVersion: INFLATION_DEPRECIATION_VERSION,
    assetInflationAdjustmentTry: r(assetAdj),
    equityInflationAdjustmentTry: r(equityAdj),
    netInflationProfitOrLossTry: r(netProfitOrLoss),
    inflationTaxImpactTry: r(inflationTaxImpact),
    normalAnnualDepreciationTry: r(normalDep),
    acceleratedFirstYearDepreciationTry: r(acceleratedDep),
    acceleratedTaxShieldGainTry: r(shieldGain),
    acceleratedTaxShieldGainEur: r(shieldGain / input.eurTryRate),
  };
}
