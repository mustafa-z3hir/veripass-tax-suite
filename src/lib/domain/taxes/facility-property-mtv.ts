/**
 * Deterministik Fabrika Tesis Vergileri (Emlak Vergisi, OSB Muafiyeti, Çevre Temizlik Vergisi)
 * ve Şirket Filo MTV + Binek Araç KKEG (Gider Kısıtlaması) Motoru.
 */

export const FACILITY_PROPERTY_MTV_VERSION = "facility-mtv-2026.12-v1";

export interface FacilityPropertyMtvInput {
  /** Fabrika bina emlak vergisi rayiç değeri (TRY) */
  buildingTaxValueTry: number;
  /** Fabrika arsa rayiç değeri (TRY) */
  landTaxValueTry: number;
  /** Büyükşehir belediyesi sınırları içinde mi? (Oranlar 2 kat uygulanır) */
  isMetropolitan: boolean;
  /** Organize Sanayi Bölgesi (OSB) içinde mi? (Bina emlak vergisi muafiyeti uygulanabilir) */
  isInOsb: boolean;
  /** Yıllık Çevre Temizlik Vergisi (ÇTV) kademesi tutarı (TRY) */
  annualSanitationTaxTry: number;
  /** Şirket binek araç adedi (ortalama yıllık MTV: 14.500 TRY) */
  passengerCarCount: number;
  /** Ticari kamyonet / tır / forklift adedi (ortalama yıllık MTV: 22.000 TRY) */
  commercialFleetCount: number;
  /** Binek araç yıllık yakıt/bakım/kiralama gideri (TRY) — %30 KKEG */
  passengerVehicleExpenseTry: number;
  eurTryRate: number;
}

export interface FacilityPropertyMtvResult {
  engineVersion: string;
  buildingPropertyTaxTry: number;
  landPropertyTaxTry: number;
  osbExemptionSavedTry: number;
  sanitationTaxTry: number;
  fleetMtvTry: number;
  /** Binek araç giderlerinin %30'u Kanunen Kabul Edilmeyen Gider (KKEG) */
  passengerVehicleKkegTry: number;
  /** KKEG sebebiyle ek %25 Kurumlar Vergisi etkisi (TRY) */
  kkegCorporateTaxImpactTry: number;
  totalAnnualFacilityAndFleetTaxTry: number;
  totalAnnualFacilityAndFleetTaxEur: number;
}

const r = (n: number, d = 2) => Math.round((n + Number.EPSILON) * 10 ** d) / 10 ** d;

export function computeFacilityPropertyAndMtv(
  input: FacilityPropertyMtvInput,
): FacilityPropertyMtvResult {
  if (
    input.buildingTaxValueTry < 0 ||
    input.landTaxValueTry < 0 ||
    input.annualSanitationTaxTry < 0 ||
    input.passengerCarCount < 0 ||
    input.commercialFleetCount < 0 ||
    input.passengerVehicleExpenseTry < 0 ||
    !(input.eurTryRate > 0)
  ) {
    throw new Error("Tesis ve filo değerleri negatif olamaz");
  }

  const metroMultiplier = input.isMetropolitan ? 2 : 1;
  const grossBuildingTax = input.buildingTaxValueTry * 0.002 * metroMultiplier;
  const buildingTax = input.isInOsb ? 0 : grossBuildingTax;
  const osbSaved = input.isInOsb ? grossBuildingTax : 0;

  const landTax = input.landTaxValueTry * 0.003 * metroMultiplier;
  const fleetMtv = input.passengerCarCount * 14_500 + input.commercialFleetCount * 22_000;

  const kkeg = input.passengerVehicleExpenseTry * 0.3;
  const kkegTaxImpact = kkeg * 0.25;

  const totalTry = buildingTax + landTax + input.annualSanitationTaxTry + fleetMtv + kkegTaxImpact;

  return {
    engineVersion: FACILITY_PROPERTY_MTV_VERSION,
    buildingPropertyTaxTry: r(buildingTax),
    landPropertyTaxTry: r(landTax),
    osbExemptionSavedTry: r(osbSaved),
    sanitationTaxTry: r(input.annualSanitationTaxTry),
    fleetMtvTry: r(fleetMtv),
    passengerVehicleKkegTry: r(kkeg),
    kkegCorporateTaxImpactTry: r(kkegTaxImpact),
    totalAnnualFacilityAndFleetTaxTry: r(totalTry),
    totalAnnualFacilityAndFleetTaxEur: r(totalTry / input.eurTryRate),
  };
}
