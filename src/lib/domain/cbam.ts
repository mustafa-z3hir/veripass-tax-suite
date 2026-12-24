/**
 * Deterministik CBAM (SKDM) + TR-ETS Madde 9 hesaplama motoru.
 *
 * KURAL: Bu dosyada yapay zeka / tahmin YOKTUR. Tüm fonksiyonlar saf (pure),
 * birim test edilmiş ve aynı girdiye her zaman aynı çıktıyı verir.
 */
import {
  DEFAULT_FACTORS,
  DEFAULT_VALUE_MARKUP,
  FactorSet,
  cbamObligationShare,
  findCbamDefault,
} from "./factors";

export interface FacilityActivity {
  /** Tesisin dönem içi elektrik tüketimi (MWh) */
  electricityMwh: number;
  /** Doğalgaz tüketimi (Sm3) */
  naturalGasSm3: number;
  /** Motorin tüketimi (litre) */
  dieselLitre: number;
  /** Proses emisyonları (tCO2e) — ör. kalsinasyon, elektrot tüketimi; elle girilir */
  processTco2: number;
}

export interface FacilityEmissions {
  directTco2: number; // Scope 1
  indirectTco2: number; // Scope 2
  breakdown: {
    naturalGasTco2: number;
    dieselTco2: number;
    processTco2: number;
    electricityTco2: number;
  };
  factorVersion: string;
}

const round = (n: number, d = 4) => {
  const p = 10 ** d;
  return Math.round((n + Number.EPSILON) * p) / p;
};

function assertNonNegative(name: string, v: number) {
  if (!Number.isFinite(v) || v < 0) {
    throw new Error(`${name} negatif veya geçersiz olamaz: ${v}`);
  }
}

export function computeFacilityEmissions(
  a: FacilityActivity,
  f: FactorSet = DEFAULT_FACTORS,
): FacilityEmissions {
  assertNonNegative("electricityMwh", a.electricityMwh);
  assertNonNegative("naturalGasSm3", a.naturalGasSm3);
  assertNonNegative("dieselLitre", a.dieselLitre);
  assertNonNegative("processTco2", a.processTco2);

  const naturalGasTco2 = a.naturalGasSm3 * f.naturalGasTco2PerSm3;
  const dieselTco2 = a.dieselLitre * f.dieselTco2PerLitre;
  const electricityTco2 = a.electricityMwh * f.gridElectricityTco2PerMwh;
  const direct = naturalGasTco2 + dieselTco2 + a.processTco2;

  return {
    directTco2: round(direct),
    indirectTco2: round(electricityTco2),
    breakdown: {
      naturalGasTco2: round(naturalGasTco2),
      dieselTco2: round(dieselTco2),
      processTco2: round(a.processTco2),
      electricityTco2: round(electricityTco2),
    },
    factorVersion: f.version,
  };
}

export interface PrecursorInput {
  name: string;
  /** 1 ton nihai ürün için kullanılan öncül madde miktarı (ton) */
  tonnesPerTonneProduct: number;
  /** Öncül maddenin spesifik gömülü emisyonu (tCO2e / ton) — tedarikçiden */
  seeTco2PerT: number;
}

export interface ProductEmbeddedInput {
  /** Tesis emisyonlarından bu ürüne kütle bazlı tahsis edilen pay (0..1) */
  allocationShare: number;
  /** Dönem içinde üretilen ürün miktarı (ton) */
  productionTonnes: number;
  precursors: PrecursorInput[];
}

export interface ProductEmbeddedResult {
  directSeeTco2PerT: number;
  indirectSeeTco2PerT: number;
  precursorSeeTco2PerT: number;
  totalSeeTco2PerT: number;
}

/**
 * Spesifik Gömülü Emisyon (SEE, tCO2e / ton ürün).
 * SEE = (tahsisli doğrudan + tahsisli dolaylı) / üretim + Σ öncül SEE × miktar
 */
export function computeProductSee(
  facility: FacilityEmissions,
  input: ProductEmbeddedInput,
): ProductEmbeddedResult {
  if (input.allocationShare < 0 || input.allocationShare > 1) {
    throw new Error("allocationShare 0 ile 1 arasında olmalıdır");
  }
  if (!(input.productionTonnes > 0)) {
    throw new Error("productionTonnes sıfırdan büyük olmalıdır");
  }
  const direct = (facility.directTco2 * input.allocationShare) / input.productionTonnes;
  const indirect = (facility.indirectTco2 * input.allocationShare) / input.productionTonnes;
  const precursor = input.precursors.reduce((sum, p) => {
    assertNonNegative(`precursor:${p.name}`, p.tonnesPerTonneProduct);
    assertNonNegative(`precursorSee:${p.name}`, p.seeTco2PerT);
    return sum + p.tonnesPerTonneProduct * p.seeTco2PerT;
  }, 0);
  return {
    directSeeTco2PerT: round(direct),
    indirectSeeTco2PerT: round(indirect),
    precursorSeeTco2PerT: round(precursor),
    totalSeeTco2PerT: round(direct + indirect + precursor),
  };
}

export interface CbamCostInput {
  cnCode: string;
  /** AB'ye ihraç edilen miktar (ton) */
  exportedTonnes: number;
  /** Gerçek (doğrulanmış) SEE, tCO2e/ton */
  actualSeeTco2PerT: number;
  /** AB ETS ortalama fiyatı, EUR/tCO2e */
  euEtsPriceEur: number;
  /** TR-ETS'de fiilen ödenen karbon fiyatı, EUR/tCO2e */
  trEtsPriceEur: number;
  /** TR-ETS ücretsiz tahsisat oranı (0..1) — fiilen ödenmeyen pay */
  trFreeAllocationShare: number;
  /** Beyan yılı (ücretsiz tahsisat kademeli kaldırma payı için) */
  year: number;
  /** CBAM kapsamında dolaylı emisyonların dahil olup olmadığı (çelik/alüminyumda varsayılan: hayır) */
  includeIndirect?: boolean;
  indirectSeeTco2PerT?: number;
}

export interface CbamCostResult {
  embeddedTco2: number;
  obligationShare: number;
  obligatedTco2: number;
  grossCbamCostEur: number;
  article9DeductionEur: number;
  netCbamCostEur: number;
  /** Varsayılan değer + ceza artırımı kullanılsaydı */
  defaultScenario: {
    defaultSeeTco2PerT: number | null;
    embeddedTco2: number;
    netCbamCostEur: number;
  };
  savingsVsDefaultEur: number;
}

/**
 * Basitleştirilmiş CBAM net maliyet hesabı.
 *
 *  gömülü = ihracat × SEE
 *  yükümlü = gömülü × yükümlülük payı(yıl)
 *  brüt   = yükümlü × AB ETS fiyatı
 *  Madde 9 mahsubu = yükümlü × TR-ETS fiyatı × (1 - TR ücretsiz tahsisat)  (brüt ile sınırlı)
 *  net    = brüt - mahsup
 */
export function computeCbamCost(i: CbamCostInput): CbamCostResult {
  assertNonNegative("exportedTonnes", i.exportedTonnes);
  assertNonNegative("actualSeeTco2PerT", i.actualSeeTco2PerT);
  assertNonNegative("euEtsPriceEur", i.euEtsPriceEur);
  assertNonNegative("trEtsPriceEur", i.trEtsPriceEur);
  if (i.trFreeAllocationShare < 0 || i.trFreeAllocationShare > 1) {
    throw new Error("trFreeAllocationShare 0 ile 1 arasında olmalıdır");
  }

  const share = cbamObligationShare(i.year);
  const effectiveTrPrice = i.trEtsPriceEur * (1 - i.trFreeAllocationShare);

  const calc = (see: number) => {
    const embedded = i.exportedTonnes * see;
    const obligated = embedded * share;
    const gross = obligated * i.euEtsPriceEur;
    const deduction = Math.min(gross, obligated * effectiveTrPrice);
    return { embedded, obligated, gross, deduction, net: gross - deduction };
  };

  const see =
    i.actualSeeTco2PerT + (i.includeIndirect ? (i.indirectSeeTco2PerT ?? 0) : 0);
  const actual = calc(see);

  const def = findCbamDefault(i.cnCode);
  const defaultSee = def ? def.defaultSeeTco2PerT * (1 + DEFAULT_VALUE_MARKUP) : null;
  // Varsayılan değer kullanıldığında yerel karbon fiyatı mahsubu için kanıt yoktur (muhafazakâr varsayım)
  const defaultCalc = defaultSee !== null
    ? (() => {
        const embedded = i.exportedTonnes * defaultSee;
        const gross = embedded * share * i.euEtsPriceEur;
        return { embedded, net: gross };
      })()
    : { embedded: actual.embedded, net: actual.net };

  return {
    embeddedTco2: round(actual.embedded),
    obligationShare: share,
    obligatedTco2: round(actual.obligated),
    grossCbamCostEur: round(actual.gross, 2),
    article9DeductionEur: round(actual.deduction, 2),
    netCbamCostEur: round(actual.net, 2),
    defaultScenario: {
      defaultSeeTco2PerT: defaultSee !== null ? round(defaultSee) : null,
      embeddedTco2: round(defaultCalc.embedded),
      netCbamCostEur: round(defaultCalc.net, 2),
    },
    savingsVsDefaultEur: round(Math.max(0, defaultCalc.net - actual.net), 2),
  };
}

/** Kütle bazlı tahsis payları: her ürünün üretim tonajının toplam içindeki payı */
export function massAllocationShares(productions: { id: string; tonnes: number }[]) {
  const total = productions.reduce((s, p) => s + p.tonnes, 0);
  const out: Record<string, number> = {};
  for (const p of productions) out[p.id] = total > 0 ? round(p.tonnes / total, 6) : 0;
  return out;
}
