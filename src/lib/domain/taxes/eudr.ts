/**
 * Deterministik AB EUDR (Ormansızlaşma Tüzüğü — EU 2023/1115) Risk & Ceza Motoru.
 *
 * Kapsam: Ahşap/Kağıt/Ambalaj paletleri, Kauçuk (otomotiv contası/lastik), Deri/Sığır,
 * Kakao, Kahve, Palm Yağı, Soya.
 * KURAL: AI/LLM YOKTUR. %100 saf TypeScript.
 */

export const EUDR_ENGINE_VERSION = "eudr-2026.12-v1";

export type EudrCommodity =
  | "WOOD_PAPER"
  | "RUBBER"
  | "CATTLE_LEATHER"
  | "PALM_OIL"
  | "SOY"
  | "COCOA_COFFEE";

export interface EudrShipmentInput {
  commodity: EudrCommodity;
  cnCode: string;
  /** AB'ye ihraç edilen sevkiyat değeri (EUR) */
  euExportValueEur: number;
  /** Firmanın yıllık AB içi toplam cirosu (EUR) — azami %4 ceza tavanı için */
  annualEuTurnoverEur: number;
  /** GeoJSON / parsel koordinatı (enlem, boylam) sağlandı mı */
  hasGeolocationPolygon: boolean;
  /** 31 Aralık 2020 sonrası ormansızlaşma olmadığı kanıtlandı mı */
  deforestationFreeVerified: boolean;
  /** AB TRACES sistemine Due Diligence Statement (DDS) girildi mi */
  hasDdsReference: boolean;
}

export interface EudrAssessmentResult {
  engineVersion: string;
  status: "COMPLIANT" | "ACTION_REQUIRED" | "HIGH_PENALTY_RISK";
  complianceScorePct: number;
  /** AB EUDR Madde 25 uyarınca azami idari para cezası tavanı (AB cironun %4'ü) */
  maxStatutoryPenaltyEur: number;
  /** Mevcut eksikliklere göre beklenen gümrük ret/ceza riski (EUR) */
  estimatedExposureEur: number;
  /** Tam uyum sağlandığında korunan değer (EUR) */
  protectedValueEur: number;
  missingControls: string[];
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function assessEudrCompliance(input: EudrShipmentInput): EudrAssessmentResult {
  if (input.euExportValueEur < 0 || input.annualEuTurnoverEur < 0) {
    throw new Error("EUDR tutarları negatif olamaz");
  }

  const missingControls: string[] = [];
  if (!input.hasGeolocationPolygon) missingControls.push("GEOLOCATION_POLYGON_MISSING");
  if (!input.deforestationFreeVerified) missingControls.push("CUTOFF_2020_UNVERIFIED");
  if (!input.hasDdsReference) missingControls.push("EU_TRACES_DDS_MISSING");

  const scorePct = Math.round(((3 - missingControls.length) / 3) * 100);
  const maxPenalty = input.annualEuTurnoverEur * 0.04;

  // Eksik kontrol oranına göre sevkiyat el koyma / ceza maruziyeti (deterministik katsayı)
  const riskFactor = missingControls.length === 0 ? 0 : missingControls.length === 1 ? 0.25 : 0.75;
  const exposure = Math.min(maxPenalty, input.euExportValueEur * riskFactor);

  const status: EudrAssessmentResult["status"] =
    missingControls.length === 0
      ? "COMPLIANT"
      : missingControls.length === 1
        ? "ACTION_REQUIRED"
        : "HIGH_PENALTY_RISK";

  return {
    engineVersion: EUDR_ENGINE_VERSION,
    status,
    complianceScorePct: scorePct,
    maxStatutoryPenaltyEur: r(maxPenalty),
    estimatedExposureEur: r(exposure),
    protectedValueEur: r(Math.max(0, input.euExportValueEur - exposure)),
    missingControls,
  };
}
