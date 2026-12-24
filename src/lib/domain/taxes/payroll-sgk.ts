/**
 * Deterministik Fabrika Bordro, Artan Oranlı Gelir Vergisi (%15-%40),
 * SGK İşveren Primi & 5 Puan Hazine İndirimi (5510 Md. 81/ı) Motoru.
 */

export const PAYROLL_SGK_VERSION = "payroll-sgk-2026.12-v1";

/** 2026 gösterge yıllık Gelir Vergisi (ücret) dilimleri (TRY) */
const INCOME_TAX_BRACKETS = [
  { upTo: 158_000, rate: 0.15 },
  { upTo: 330_000, rate: 0.2 },
  { upTo: 1_200_000, rate: 0.27 },
  { upTo: 4_300_000, rate: 0.35 },
  { upTo: Infinity, rate: 0.4 },
] as const;

export function computeProgressiveIncomeTax(annualTaxableBaseTry: number): number {
  if (annualTaxableBaseTry <= 0) return 0;
  let remaining = annualTaxableBaseTry;
  let prevCap = 0;
  let tax = 0;
  for (const b of INCOME_TAX_BRACKETS) {
    const slice = Math.min(remaining, b.upTo - prevCap);
    if (slice <= 0) break;
    tax += slice * b.rate;
    remaining -= slice;
    prevCap = b.upTo;
  }
  return tax;
}

export interface PayrollSgkInput {
  /** Fabrika toplam çalışan sayısı */
  employeeCount: number;
  /** Çalışan başına aylık ortalama brüt maaş (TRY) */
  avgMonthlyGrossTry: number;
  /** 5510 sayılı Kanun 5 puanlık SGK işveren hazine indirimi uygulanıyor mu? */
  has5PointSgkDiscount: boolean;
  eurTryRate: number;
}

export interface PayrollSgkResult {
  engineVersion: string;
  annualGrossPayrollTry: number;
  annualEmployeeSgkTry: number;
  annualIncomeTaxTry: number;
  annualStampTaxTry: number;
  annualNetPaidToStaffTry: number;
  /** İndirimsiz brüt SGK + işsizlik işveren payı (%20.5 + %2 = %22.5) */
  grossEmployerSgkTry: number;
  /** 5510 5 puan hazine indirimi kazancı (TRY) */
  fivePointDiscountSavedTry: number;
  /** Toplam yıllık işveren maliyeti (Brüt + Net İşveren SGK) */
  totalAnnualEmployerCostTry: number;
  totalAnnualEmployerCostEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeFactoryPayrollAndSgk(input: PayrollSgkInput): PayrollSgkResult {
  if (input.employeeCount < 0 || input.avgMonthlyGrossTry < 0 || !(input.eurTryRate > 0)) {
    throw new Error("Çalışan sayısı, brüt maaş ve kur negatif olamaz");
  }
  const annualGrossPerEmp = input.avgMonthlyGrossTry * 12;
  const empSgkPerEmp = annualGrossPerEmp * 0.15; // %14 SGK + %1 İşsizlik
  const taxablePerEmp = Math.max(0, annualGrossPerEmp - empSgkPerEmp);
  const incomeTaxPerEmp = computeProgressiveIncomeTax(taxablePerEmp);
  const stampTaxPerEmp = annualGrossPerEmp * 0.00759;
  const netPerEmp = annualGrossPerEmp - empSgkPerEmp - incomeTaxPerEmp - stampTaxPerEmp;

  const annualGrossPayroll = annualGrossPerEmp * input.employeeCount;
  const grossEmployerSgk = annualGrossPayroll * 0.225; // %20.5 SGK + %2 İşsizlik
  const discount = input.has5PointSgkDiscount ? annualGrossPayroll * 0.05 : 0;
  const netEmployerSgk = grossEmployerSgk - discount;
  const totalEmployerCost = annualGrossPayroll + netEmployerSgk;

  return {
    engineVersion: PAYROLL_SGK_VERSION,
    annualGrossPayrollTry: r(annualGrossPayroll),
    annualEmployeeSgkTry: r(empSgkPerEmp * input.employeeCount),
    annualIncomeTaxTry: r(incomeTaxPerEmp * input.employeeCount),
    annualStampTaxTry: r(stampTaxPerEmp * input.employeeCount),
    annualNetPaidToStaffTry: r(netPerEmp * input.employeeCount),
    grossEmployerSgkTry: r(grossEmployerSgk),
    fivePointDiscountSavedTry: r(discount),
    totalAnnualEmployerCostTry: r(totalEmployerCost),
    totalAnnualEmployerCostEur: r(totalEmployerCost / input.eurTryRate),
  };
}
