/**
 * Deterministik Yurt Dışı Stopaj (Tevkifat / ÇVÖA) &
 * Transfer Fiyatlandırması (Örtülü Kazanç Riski) Motoru.
 */

export const WITHHOLDING_TP_VERSION = "withholding-tp-2026.12-v1";

export interface WithholdingTpInput {
  /** Yurt dışı tedarikçiye yapılan net yazılım/hizmet/royalti ödemesi (EUR) */
  crossBorderNetPaymentEur: number;
  /** Yerel kanuni stopaj oranı (ör. 0.20 = %20) */
  localWithholdingRate: number;
  /** Çifte Vergilendirmeyi Önleme Anlaşması (ÇVÖA) indirimli oranı (ör. 0.10 = %10) */
  treatyWithholdingRate: number;
  /** Mukimlik belgesi (Certificate of Residence) alındı mı? */
  hasResidenceCertificate: boolean;
  /** İlişkili yurt dışı şirkete yapılan satış tutarı (EUR) */
  relatedPartySalesEur: number;
  /** Emsal fiyattan sapma oranı (ör. 0.08 = %8 düşük satış) */
  armLengthDeviationRate: number;
  eurTryRate: number;
}

export interface WithholdingTpResult {
  engineVersion: string;
  appliedWithholdingRatePct: number;
  grossedUpPaymentEur: number;
  withholdingTaxEur: number;
  /** Mukimlik belgesi + ÇVÖA sayesinde sağlanan stopaj tasarrufu (EUR) */
  treatySavingsEur: number;
  /** Transfer fiyatlandırması örtülü kazanç matrah farkı (EUR) */
  tpDisguisedProfitEur: number;
  /** %25 Kurumlar Vergisi + 1 kat vergi ziyaı cezası riski (EUR) */
  tpTaxAndPenaltyRiskEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeWithholdingAndTp(input: WithholdingTpInput): WithholdingTpResult {
  if (
    input.crossBorderNetPaymentEur < 0 ||
    input.relatedPartySalesEur < 0 ||
    input.armLengthDeviationRate < 0 ||
    !(input.eurTryRate > 0)
  ) {
    throw new Error("Stopaj ve Transfer Fiyatlandırması tutarları negatif olamaz");
  }

  const localGross = input.crossBorderNetPaymentEur / (1 - input.localWithholdingRate);
  const localWht = localGross - input.crossBorderNetPaymentEur;

  const activeRate = input.hasResidenceCertificate
    ? Math.min(input.localWithholdingRate, input.treatyWithholdingRate)
    : input.localWithholdingRate;

  const appliedGross = input.crossBorderNetPaymentEur / (1 - activeRate);
  const appliedWht = appliedGross - input.crossBorderNetPaymentEur;
  const treatySavings = Math.max(0, localWht - appliedWht);

  // Örtülü kazanç farkı + %25 KVK + 1 kat vergi ziyaı = fark × 0.50
  const tpDiff = input.relatedPartySalesEur * input.armLengthDeviationRate;
  const tpRisk = tpDiff * 0.25 * 2;

  return {
    engineVersion: WITHHOLDING_TP_VERSION,
    appliedWithholdingRatePct: r(activeRate * 100, 2),
    grossedUpPaymentEur: r(appliedGross),
    withholdingTaxEur: r(appliedWht),
    treatySavingsEur: r(treatySavings),
    tpDisguisedProfitEur: r(tpDiff),
    tpTaxAndPenaltyRiskEur: r(tpRisk),
  };
}
