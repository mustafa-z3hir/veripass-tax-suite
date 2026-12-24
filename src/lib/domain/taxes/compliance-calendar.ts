/**
 * Türkiye & AB Uyum/Beyan Takvimi ve 6183 Md. 51 Gecikme Zammı / VUK 371 Pişmanlık Simülatörü.
 */

export interface TaxCalendarItem {
  id: string;
  titleTr: string;
  authority: "GİB" | "SGK" | "AB Komisyonu" | "KGK" | "Belediye";
  frequency: "Aylık" | "3 Aylık" | "Yıllık";
  dueRule: string;
  nextDueDate: string;
  status: "YAKLAŞIYOR" | "PLANLANDI" | "KRİTİK";
  lawRef: string;
}

export const CORPORATE_TAX_CALENDAR: TaxCalendarItem[] = [
  {
    id: "mphb",
    titleTr: "Muhtasar ve Prim Hizmet Beyannamesi (Stopaj + SGK)",
    authority: "GİB",
    frequency: "Aylık",
    dueRule: "Takip eden ayın 26'sı",
    nextDueDate: "2026-12-26",
    status: "YAKLAŞIYOR",
    lawRef: "GVK Md. 98 / 5510",
  },
  {
    id: "kdv1",
    titleTr: "KDV-1 & İhracat KDV İadesi Listeleri",
    authority: "GİB",
    frequency: "Aylık",
    dueRule: "Takip eden ayın 28'i",
    nextDueDate: "2026-12-28",
    status: "YAKLAŞIYOR",
    lawRef: "KDVK Md. 11/1-a, 41",
  },
  {
    id: "gekap",
    titleTr: "GEKAP (Geri Kazanım Katılım Payı) Beyannamesi",
    authority: "GİB",
    frequency: "3 Aylık",
    dueRule: "Çeyrek sonunu izleyen ayın son günü",
    nextDueDate: "2027-01-31",
    status: "PLANLANDI",
    lawRef: "2872 Çevre K. Ek-1",
  },
  {
    id: "cbam",
    titleTr: "AB CBAM (SKDM) Çeyreklik / Yıllık Emisyon Beyanı",
    authority: "AB Komisyonu",
    frequency: "3 Aylık",
    dueRule: "Çeyrek bitiminden itibaren 1 ay",
    nextDueDate: "2027-01-31",
    status: "KRİTİK",
    lawRef: "(AB) 2023/956",
  },
  {
    id: "kvk",
    titleTr: "Kurumlar Vergisi + Transfer Fiyatlandırması Ek-3 Formu",
    authority: "GİB",
    frequency: "Yıllık",
    dueRule: "Nisan ayının son günü",
    nextDueDate: "2027-04-30",
    status: "PLANLANDI",
    lawRef: "KVK Md. 13, 14, 32",
  },
  {
    id: "tsrs",
    titleTr: "KGK TSRS 1-2 & GDS 3000 Güvence Raporu",
    authority: "KGK",
    frequency: "Yıllık",
    dueRule: "Yıllık Faaliyet Raporu ile birlikte",
    nextDueDate: "2027-04-30",
    status: "PLANLANDI",
    lawRef: "KGK TSRS 1-2 / GDS 3000",
  },
  {
    id: "mtv",
    titleTr: "Filo MTV 1. Taksit & Emlak Vergisi 1. Taksit",
    authority: "Belediye",
    frequency: "Yıllık",
    dueRule: "Ocak / Mayıs sonu",
    nextDueDate: "2027-01-31",
    status: "PLANLANDI",
    lawRef: "197 MTVK / 1319 Emlak K.",
  },
];

export interface LatePenaltyInput {
  principalTaxTry: number;
  daysLate: number;
  /** Aylık gecikme zammı oranı (6183 Md. 51 gösterge: %4.5 = 0.045) */
  monthlyInterestRate: number;
  /** VUK 371 Pişmanlık ile kendiliğinden beyan mı? (Evetse 1 kat vergi ziyaı cezası kalkar) */
  useVoluntaryDisclosureVuk371: boolean;
}

export interface LatePenaltyResult {
  lateInterestTry: number;
  taxLossPenaltyTry: number;
  penaltySavedByVuk371Try: number;
  totalPayableWithDelayTry: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeLateTaxPenalty(input: LatePenaltyInput): LatePenaltyResult {
  if (input.principalTaxTry < 0 || input.daysLate < 0 || input.monthlyInterestRate < 0) {
    throw new Error("Gecikme zammı girdileri negatif olamaz");
  }
  const lateInterest = input.principalTaxTry * input.monthlyInterestRate * (input.daysLate / 30);
  const fullTaxLossPenalty = input.daysLate > 0 ? input.principalTaxTry * 1.0 : 0; // 1 kat vergi ziyaı
  const appliedPenalty = input.useVoluntaryDisclosureVuk371 ? 0 : fullTaxLossPenalty;
  const saved = input.useVoluntaryDisclosureVuk371 ? fullTaxLossPenalty : 0;

  return {
    lateInterestTry: r(lateInterest),
    taxLossPenaltyTry: r(appliedPenalty),
    penaltySavedByVuk371Try: r(saved),
    totalPayableWithDelayTry: r(input.principalTaxTry + lateInterest + appliedPenalty),
  };
}
