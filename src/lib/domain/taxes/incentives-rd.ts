/**
 * Deterministik Ar-Ge İndirimi (5746), Teknopark İstisnası (4691) &
 * Yatırım Teşvik / İndirimli Kurumlar Vergisi Motoru.
 */

export const INCENTIVES_RD_VERSION = "incentives-rd-2026.12-v1";

export interface IncentivesRdInput {
  /** Dönem Ar-Ge / Tasarım harcaması (TRY) */
  rdSpendTry: number;
  /** Önceki yıl Ar-Ge harcaması (TRY) — artışın %50'si ilave indirim için */
  prevYearRdSpendTry: number;
  /** Ar-Ge / Teknopark personel brüt maaş toplamı (TRY) */
  rdPayrollTry: number;
  /** Doktora/lisans ağırlıklı ortalama gelir vergisi stopaj destek oranı (0.80..0.95) */
  payrollWithholdingSupportRate: number;
  /** Yatırım Teşvik Belgesi harcaması (TRY) */
  incentiveCapexTry: number;
  /** Bölgesel Yatırım Katkı Oranı (YKO, ör. 0.30 = %30) */
  investmentContributionRate: number;
  /** Kurumlar vergisi oranı (ör. 0.25) */
  corporateTaxRate: number;
  eurTryRate: number;
}

export interface IncentivesRdResult {
  engineVersion: string;
  rdBaseDeductionTry: number;
  rdIncrementalBonusTry: number;
  rdCorporateTaxSavedTry: number;
  payrollWithholdingSavedTry: number;
  sgkEmployerSupportTry: number;
  investmentTaxCreditCapTry: number;
  totalIncentiveBenefitTry: number;
  totalIncentiveBenefitEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeIncentivesAndRd(input: IncentivesRdInput): IncentivesRdResult {
  if (
    input.rdSpendTry < 0 ||
    input.prevYearRdSpendTry < 0 ||
    input.rdPayrollTry < 0 ||
    input.incentiveCapexTry < 0 ||
    !(input.eurTryRate > 0)
  ) {
    throw new Error("Teşvik ve Ar-Ge tutarları negatif olamaz");
  }
  const rdBase = input.rdSpendTry;
  const rdIncremental = Math.max(0, input.rdSpendTry - input.prevYearRdSpendTry) * 0.5;
  const rdTaxSaved = (rdBase + rdIncremental) * input.corporateTaxRate;

  // Ortalama %18 efektif gelir vergisi stopajı × destek oranı + SGK işveren payı (~%15.5) × %50 destek
  const payrollWithholdingSaved = input.rdPayrollTry * 0.18 * input.payrollWithholdingSupportRate;
  const sgkSupport = input.rdPayrollTry * 0.155 * 0.5;

  const investmentCreditCap = input.incentiveCapexTry * input.investmentContributionRate;
  const totalTry = rdTaxSaved + payrollWithholdingSaved + sgkSupport + investmentCreditCap;

  return {
    engineVersion: INCENTIVES_RD_VERSION,
    rdBaseDeductionTry: r(rdBase),
    rdIncrementalBonusTry: r(rdIncremental),
    rdCorporateTaxSavedTry: r(rdTaxSaved),
    payrollWithholdingSavedTry: r(payrollWithholdingSaved),
    sgkEmployerSupportTry: r(sgkSupport),
    investmentTaxCreditCapTry: r(investmentCreditCap),
    totalIncentiveBenefitTry: r(totalTry),
    totalIncentiveBenefitEur: r(totalTry / input.eurTryRate),
  };
}
