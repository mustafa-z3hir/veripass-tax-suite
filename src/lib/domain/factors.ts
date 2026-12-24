/**
 * Emisyon faktörleri ve mevzuat parametreleri.
 *
 * UYARI: Buradaki sayısal değerler DEMO / GÖSTERGE niteliğindedir.
 * Canlı kullanımdan önce Sürdürülebilirlik ekibi tarafından
 * resmi kaynaklarla (AB CBAM Uygulama Tüzükleri, IPCC 2006, TEİAŞ/ETKB
 * şebeke faktörü yayınları, TR-ETS ikincil mevzuatı) doğrulanmalıdır.
 * Tüm değerler versiyonlanır; hesaplama sonuçları hangi versiyonla
 * üretildiğini kaydeder.
 */

export const FACTOR_SET_VERSION = "demo-2026.12-v1";

export interface FactorSet {
  version: string;
  /** Türkiye şebeke elektriği, tCO2 / MWh (gösterge) */
  gridElectricityTco2PerMwh: number;
  /** Doğalgaz yanması, tCO2 / Sm3 (IPCC varsayılanı ~56.1 tCO2/TJ, ~34.4 MJ/Sm3 NCV) */
  naturalGasTco2PerSm3: number;
  /** Motorin, tCO2 / litre */
  dieselTco2PerLitre: number;
}

export const DEFAULT_FACTORS: FactorSet = {
  version: FACTOR_SET_VERSION,
  gridElectricityTco2PerMwh: 0.44,
  naturalGasTco2PerSm3: 0.00193,
  dieselTco2PerLitre: 0.00268,
};

/**
 * CBAM kapsamındaki ürünler için GÖSTERGE varsayılan (default) spesifik
 * gömülü emisyon değerleri (tCO2e / ton ürün) ve ceza artırım oranı.
 * Resmi değerler AB Komisyonu tarafından ülke bazında yayımlanır —
 * bu tablo yalnızca demo amaçlıdır.
 */
export interface CbamDefault {
  cnPrefix: string;
  label: string;
  defaultSeeTco2PerT: number;
}

export const CBAM_DEFAULTS_DEMO: CbamDefault[] = [
  { cnPrefix: "7208", label: "Sıcak haddelenmiş yassı çelik", defaultSeeTco2PerT: 2.3 },
  { cnPrefix: "7318", label: "Cıvata, somun, vida (çelik)", defaultSeeTco2PerT: 2.6 },
  { cnPrefix: "72", label: "Demir ve çelik (genel)", defaultSeeTco2PerT: 2.4 },
  { cnPrefix: "73", label: "Demir/çelik eşya (genel)", defaultSeeTco2PerT: 2.7 },
  { cnPrefix: "7601", label: "İşlenmemiş alüminyum", defaultSeeTco2PerT: 8.5 },
  { cnPrefix: "76", label: "Alüminyum (genel)", defaultSeeTco2PerT: 9.0 },
];

/** Varsayılan değer kullanımına uygulanan ceza artırımı (demo: %20) */
export const DEFAULT_VALUE_MARKUP = 0.2;

/**
 * AB ETS ücretsiz tahsisatın kademeli kaldırılmasına paralel olarak
 * CBAM sertifika yükümlülüğüne tabi pay (1 - ücretsiz tahsisat payı).
 * Kaynak: (AB) 2023/959 ETS Direktifi değişikliği — basitleştirilmiş.
 */
export const CBAM_OBLIGATION_SHARE_BY_YEAR: Record<number, number> = {
  2026: 0.025,
  2027: 0.05,
  2028: 0.1,
  2029: 0.225,
  2030: 0.485,
  2031: 0.61,
  2032: 0.735,
  2033: 0.86,
  2034: 1.0,
};

export function cbamObligationShare(year: number): number {
  if (year < 2026) return 0;
  if (year >= 2034) return 1;
  return CBAM_OBLIGATION_SHARE_BY_YEAR[year] ?? 1;
}

export function findCbamDefault(cnCode: string): CbamDefault | undefined {
  const clean = cnCode.replace(/\D/g, "");
  return [...CBAM_DEFAULTS_DEMO]
    .sort((a, b) => b.cnPrefix.length - a.cnPrefix.length)
    .find((d) => clean.startsWith(d.cnPrefix));
}

/** CN/GTİP kodunun CBAM kapsamındaki demir-çelik veya alüminyum olup olmadığı (MVP kapsamı) */
export function isCbamGoods(cnCode: string | undefined): boolean {
  if (!cnCode) return false;
  const clean = cnCode.replace(/\D/g, "");
  return /^(72|73|76)/.test(clean);
}
