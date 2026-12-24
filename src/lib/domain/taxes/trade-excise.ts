/**
 * Deterministik İhracat KDV İadesi (3065 Md. 11/1-a), ÖTV İstisnası (4760)
 * ve Gümrük Vergisi / Menşe (A.TR - EUR.1) Tasarruf Motoru.
 *
 * KURAL: AI/LLM YOKTUR. %100 saf, versiyonlanmış TypeScript fonksiyonları.
 */

export const TRADE_EXCISE_ENGINE_VERSION = "trade-excise-2026.12-v1";

export interface TradeExciseInput {
  /** Dönemsel ihracat faturası bedeli (EUR) */
  exportValueEur: number;
  /** EUR/TRY kuru */
  eurTryRate: number;
  /** İhracatla ilişkili yüklenilen KDV (TRY) */
  incurredVatTry: number;
  /** İhracat KDV üst sınır oranı (genel %20 veya indirimli %10) */
  vatRate: number;
  /** Üretimde kullanılan ÖTV'ye tabi girdi/ihraç ÖTV tutarı (TRY) */
  exciseTaxPaidTry: number;
  /** A.TR / EUR.1 menşe belgesi düzenlendi mi? */
  hasOriginCertificate: boolean;
  /** Menşe belgesi yoksa AB/alıcı ülkenin uyguladığı MFN gümrük vergisi oranı (ör. 0.065 = %6.5) */
  mfnCustomsDutyRate: number;
}

export interface TradeExciseResult {
  engineVersion: string;
  exportValueTry: number;
  /** 3065 Md. 11/1-a azami KDV iade sınırı (TRY) */
  maxRefundableVatCapTry: number;
  /** Fiilen iade alınabilecek KDV (TRY) */
  refundableVatTry: number;
  refundableVatEur: number;
  /** ÖTV ihracat istisnası / tecil-terkin kazancı (TRY & EUR) */
  exciseExemptionTry: number;
  exciseExemptionEur: number;
  /** A.TR / EUR.1 ile korunan gümrük vergisi (EUR) */
  customsDutySavedEur: number;
  /** İhracatçının toplam nakit iade + gümrük vergisi koruması (EUR) */
  totalTaxBenefitEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeTradeAndExciseTaxes(input: TradeExciseInput): TradeExciseResult {
  if (
    input.exportValueEur < 0 ||
    input.incurredVatTry < 0 ||
    input.exciseTaxPaidTry < 0 ||
    !(input.eurTryRate > 0)
  ) {
    throw new Error("Geçersiz KDV/ÖTV/Gümrük girdisi");
  }
  if (input.vatRate < 0 || input.vatRate > 0.3 || input.mfnCustomsDutyRate < 0 || input.mfnCustomsDutyRate > 0.5) {
    throw new Error("Vergi oranı aralık dışı");
  }

  const exportValueTry = input.exportValueEur * input.eurTryRate;
  const maxVatCapTry = exportValueTry * input.vatRate;
  const refundableVatTry = Math.min(input.incurredVatTry, maxVatCapTry);
  const refundableVatEur = refundableVatTry / input.eurTryRate;

  const exciseExemptionTry = input.exciseTaxPaidTry;
  const exciseExemptionEur = exciseExemptionTry / input.eurTryRate;

  const customsDutySavedEur = input.hasOriginCertificate
    ? input.exportValueEur * input.mfnCustomsDutyRate
    : 0;

  return {
    engineVersion: TRADE_EXCISE_ENGINE_VERSION,
    exportValueTry: r(exportValueTry),
    maxRefundableVatCapTry: r(maxVatCapTry),
    refundableVatTry: r(refundableVatTry),
    refundableVatEur: r(refundableVatEur),
    exciseExemptionTry: r(exciseExemptionTry),
    exciseExemptionEur: r(exciseExemptionEur),
    customsDutySavedEur: r(customsDutySavedEur),
    totalTaxBenefitEur: r(refundableVatEur + exciseExemptionEur + customsDutySavedEur),
  };
}
