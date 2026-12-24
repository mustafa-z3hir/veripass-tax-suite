/**
 * Deterministik Kurumlar Vergisi (KVK %25 / İhracatçı %20 / İmalatçı %24),
 * Türkiye Yerel Asgari Kurumlar Vergisi (%10) ve OECD Pillar Two (%15 Küresel Asgari Vergi) Motoru.
 */

export const CORPORATE_PILLAR2_VERSION = "corp-pillar2-2026.12-v1";

export interface CorporatePillar2Input {
  /** Ticari bilanço kârı (TRY) */
  commercialProfitTry: number;
  /** İhracat hasılatının toplam hasılata oranı (0..1) — ihracat kazancına 5 puan indirim (%20) */
  exportRevenueShare: number;
  /** Sanayi sicil belgeli imalat kazancı oranı (0..1) — kalan kısma 1 puan indirim (%24) */
  manufacturingShare: number;
  /** İstisna ve indirimler (iştirak kazancı, Ar-Ge vb.) toplamı (TRY) */
  exemptionsAndDeductionsTry: number;
  /** Çok uluslu grup cirosu 750M EUR üstünde mi? (OECD Pillar Two kapsamı) */
  isPillar2InScope: boolean;
  eurTryRate: number;
}

export interface CorporatePillar2Result {
  engineVersion: string;
  taxableBaseTry: number;
  effectiveStatutoryRatePct: number;
  standardCorporateTaxTry: number;
  /** Yerel Asgari Kurumlar Vergisi (%10) tabanı */
  domesticMinimumTaxTry: number;
  /** Ödenecek nihai Türkiye Kurumlar Vergisi (TRY) */
  finalDomesticTaxTry: number;
  /** Efektif vergi oranı (%) */
  effectiveTaxRatePct: number;
  /** OECD Pillar Two %15'e tamamlama (Top-Up Tax) tutarı (TRY & EUR) */
  pillar2TopUpTry: number;
  pillar2TopUpEur: number;
  /** İhracatçı 5 puan indirimi sayesinde sağlanan vergi tasarrufu (TRY) */
  exportRateDiscountSavedTry: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeCorporateAndPillar2(
  input: CorporatePillar2Input,
): CorporatePillar2Result {
  if (input.commercialProfitTry < 0 || input.exemptionsAndDeductionsTry < 0 || !(input.eurTryRate > 0)) {
    throw new Error("Kâr, istisna ve kur negatif olamaz");
  }
  const expShare = Math.min(1, Math.max(0, input.exportRevenueShare));
  const mfgShare = Math.min(1 - expShare, Math.max(0, input.manufacturingShare));
  const otherShare = Math.max(0, 1 - expShare - mfgShare);

  // %20 ihracat, %24 imalat, %25 genel
  const weightedRate = expShare * 0.2 + mfgShare * 0.24 + otherShare * 0.25;
  const taxableBase = Math.max(0, input.commercialProfitTry - input.exemptionsAndDeductionsTry);
  const standardTax = taxableBase * weightedRate;

  // Türkiye Yerel Asgari Kurumlar Vergisi: indirim/istisna öncesi kârın %10'u
  const domesticMinimum = input.commercialProfitTry * 0.1;
  const finalDomesticTax = Math.max(standardTax, domesticMinimum);

  const etr = input.commercialProfitTry > 0 ? finalDomesticTax / input.commercialProfitTry : 0;

  // OECD Pillar Two (%15 küresel asgari vergi)
  const pillar2TopUpTry =
    input.isPillar2InScope && etr < 0.15
      ? input.commercialProfitTry * (0.15 - etr)
      : 0;

  const exportDiscountSaved = taxableBase * expShare * 0.05;

  return {
    engineVersion: CORPORATE_PILLAR2_VERSION,
    taxableBaseTry: r(taxableBase),
    effectiveStatutoryRatePct: r(weightedRate * 100, 2),
    standardCorporateTaxTry: r(standardTax),
    domesticMinimumTaxTry: r(domesticMinimum),
    finalDomesticTaxTry: r(finalDomesticTax),
    effectiveTaxRatePct: r(etr * 100, 2),
    pillar2TopUpTry: r(pillar2TopUpTry),
    pillar2TopUpEur: r(pillar2TopUpTry / input.eurTryRate),
    exportRateDiscountSavedTry: r(exportDiscountSaved),
  };
}
