/**
 * Deterministik Damga Vergisi (488), KKDF (%6), BSMV (%5) ve
 * Dijital Hizmet Vergisi (DHV %7.5) Motoru.
 */

export const STAMP_KKDF_DHV_VERSION = "stamp-kkdf-dhv-2026.12-v1";

/** 2026 gösterge sözleşme damga vergisi tavanı (TRY) */
export const STAMP_TAX_CAP_TRY = 24_500_000;

export interface StampKkdfDhvInput {
  /** Yurt içi sözleşme tutarı (TRY) — binde 9.48 damga vergisi */
  domesticContractValueTry: number;
  /** İhracat / döviz kazandırıcı sözleşme tutarı (TRY) — Damga Vergisinden istisna */
  exportContractValueTry: number;
  /** Vadeli ithalat tutarı (TRY) — %6 KKDF */
  deferredImportTry: number;
  /** Banka/kredi faiz & komisyon gideri (TRY) — %5 BSMV */
  bankFinanceCostTry: number;
  /** Türkiye'de elde edilen dijital hizmet hasılatı (TRY) — %7.5 DHV */
  digitalServiceRevenueTry: number;
  eurTryRate: number;
}

export interface StampKkdfDhvResult {
  engineVersion: string;
  stampTaxPayableTry: number;
  stampTaxExportExemptionSavedTry: number;
  kkdfCostTry: number;
  bsmvCostTry: number;
  digitalServiceTaxTry: number;
  totalTransactionTaxTry: number;
  totalTransactionTaxEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeStampKkdfDhv(input: StampKkdfDhvInput): StampKkdfDhvResult {
  if (
    input.domesticContractValueTry < 0 ||
    input.exportContractValueTry < 0 ||
    input.deferredImportTry < 0 ||
    input.bankFinanceCostTry < 0 ||
    input.digitalServiceRevenueTry < 0 ||
    !(input.eurTryRate > 0)
  ) {
    throw new Error("İşlem vergisi tutarları negatif olamaz");
  }

  const stampPayable = Math.min(STAMP_TAX_CAP_TRY, input.domesticContractValueTry * 0.00948);
  const stampExemptionSaved = Math.min(STAMP_TAX_CAP_TRY, input.exportContractValueTry * 0.00948);
  const kkdf = input.deferredImportTry * 0.06;
  const bsmv = input.bankFinanceCostTry * 0.05;
  const dhv = input.digitalServiceRevenueTry * 0.075;
  const totalTry = stampPayable + kkdf + bsmv + dhv;

  return {
    engineVersion: STAMP_KKDF_DHV_VERSION,
    stampTaxPayableTry: r(stampPayable),
    stampTaxExportExemptionSavedTry: r(stampExemptionSaved),
    kkdfCostTry: r(kkdf),
    bsmvCostTry: r(bsmv),
    digitalServiceTaxTry: r(dhv),
    totalTransactionTaxTry: r(totalTry),
    totalTransactionTaxEur: r(totalTry / input.eurTryRate),
  };
}
