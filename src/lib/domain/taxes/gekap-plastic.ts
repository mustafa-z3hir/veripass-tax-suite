/**
 * Deterministik Türkiye GEKAP (Geri Kazanım Katılım Payı) &
 * AB Plastik Ambalaj Vergisi (EU Plastic Own Resource - 0.80 EUR/kg) Motoru.
 *
 * KURAL: AI/LLM YOKTUR. %100 saf, versiyonlanmış TypeScript fonksiyonları.
 * Not: Birim tutarlar (TRY/kg veya TRY/adet) gösterge niteliğindedir; her yıl
 * Çevre, Şehircilik ve İklim Değişikliği Bakanlığı / Hazine tebliği ile güncellenir.
 */

export const GEKAP_ENGINE_VERSION = "gekap-plastic-2026.12-v1";

/** AB Plastik Ambalaj Öz Kaynak Vergisi (EUR / kg geri dönüştürülmemiş plastik) */
export const EU_PLASTIC_TAX_EUR_PER_KG = 0.8;

/** Gösterge GEKAP birim tarifeleri (TRY / kg) */
export const GEKAP_RATES_TRY_PER_KG = {
  PLASTIC_PACKAGING: 2.2,
  METAL_PACKAGING: 1.5,
  GLASS_PACKAGING: 0.75,
  PAPER_CARDBOARD: 0.85,
  WOOD_PALLET: 0.45,
} as const;

export type PackagingMaterial = keyof typeof GEKAP_RATES_TRY_PER_KG;

export interface GekapPackagingItem {
  material: PackagingMaterial;
  /** Yurt içi piyasaya sürülen miktar (kg) */
  domesticKg: number;
  /** AB'ye ihraç edilen ambalaj miktarı (kg) — GEKAP'tan muaf, AB Plastik Vergisine tabi olabilir */
  exportedToEuKg: number;
  /** Geri dönüştürülmüş plastik içerik oranı (0..1) — yalnızca plastik için AB vergisini azaltır */
  recycledContentShare?: number;
}

export interface GekapPlasticInput {
  items: GekapPackagingItem[];
  /** EUR/TRY kuru (konsolide EUR özet için) */
  eurTryRate: number;
}

export interface GekapLineResult {
  material: PackagingMaterial;
  domesticKg: number;
  exportedToEuKg: number;
  gekapRateTryPerKg: number;
  gekapLiabilityTry: number;
  euPlasticTaxEur: number;
  euPlasticTaxSavingsFromRecycledEur: number;
}

export interface GekapPlasticResult {
  engineVersion: string;
  totalGekapTry: number;
  totalGekapEur: number;
  totalEuPlasticTaxEur: number;
  totalRecycledSavingsEur: number;
  totalCombinedEur: number;
  lines: GekapLineResult[];
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeGekapAndEuPlasticTax(input: GekapPlasticInput): GekapPlasticResult {
  if (!(input.eurTryRate > 0)) {
    throw new Error("eurTryRate sıfırdan büyük olmalıdır");
  }

  let totalGekapTry = 0;
  let totalEuPlasticTaxEur = 0;
  let totalRecycledSavingsEur = 0;

  const lines: GekapLineResult[] = input.items.map((item) => {
    if (item.domesticKg < 0 || item.exportedToEuKg < 0) {
      throw new Error(`Negatif ambalaj miktarı olamaz: ${item.material}`);
    }
    const recycled = Math.min(1, Math.max(0, item.recycledContentShare ?? 0));
    const rate = GEKAP_RATES_TRY_PER_KG[item.material];
    const gekapTry = item.domesticKg * rate;

    let euPlasticEur = 0;
    let savingsEur = 0;
    if (item.material === "PLASTIC_PACKAGING") {
      const grossPlasticEur = item.exportedToEuKg * EU_PLASTIC_TAX_EUR_PER_KG;
      euPlasticEur = grossPlasticEur * (1 - recycled);
      savingsEur = grossPlasticEur - euPlasticEur;
    }

    totalGekapTry += gekapTry;
    totalEuPlasticTaxEur += euPlasticEur;
    totalRecycledSavingsEur += savingsEur;

    return {
      material: item.material,
      domesticKg: r(item.domesticKg, 2),
      exportedToEuKg: r(item.exportedToEuKg, 2),
      gekapRateTryPerKg: rate,
      gekapLiabilityTry: r(gekapTry),
      euPlasticTaxEur: r(euPlasticEur),
      euPlasticTaxSavingsFromRecycledEur: r(savingsEur),
    };
  });

  const totalGekapEur = totalGekapTry / input.eurTryRate;

  return {
    engineVersion: GEKAP_ENGINE_VERSION,
    totalGekapTry: r(totalGekapTry),
    totalGekapEur: r(totalGekapEur),
    totalEuPlasticTaxEur: r(totalEuPlasticTaxEur),
    totalRecycledSavingsEur: r(totalRecycledSavingsEur),
    totalCombinedEur: r(totalGekapEur + totalEuPlasticTaxEur),
    lines,
  };
}
