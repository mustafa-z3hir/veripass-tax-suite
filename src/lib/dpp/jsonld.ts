/**
 * W3C JSON-LD (UNTP / AB ESPR 2024/1781 uyumlu) Dijital Ürün Pasaportu çıktısı.
 * TR ve EN alan etiketleri içerir (ARCHITECTURE.md Kural 4).
 */
export interface DppJsonLdInput {
  id: string;
  digitalLinkUrl: string;
  gtin: string;
  batchNo: string;
  status: string;
  productNameTr: string;
  productNameEn: string;
  cnCode: string;
  sector: string;
  manufacturerName: string;
  manufacturerCountry: string;
  facilityName?: string;
  facilityMasked: boolean;
  embeddedTco2PerT: number | null;
  carbonVerified: boolean;
  recycledContentPct: number | null;
  composition: Array<{ material: string; materialEn?: string; pct: number }>;
  productionDate?: string | null;
  publishedAt?: string | null;
  payloadHash: string | null;
}

export function buildDppJsonLd(input: DppJsonLdInput) {
  return {
    "@context": [
      "https://www.w3.org/ns/credentials/v2",
      "https://test.uncefact.org/vocabulary/untp/dpp/0/",
      {
        espr: "https://w3id.org/espr#",
        gs1: "https://gs1.org/voc/",
        VERIPASS: "https://complyos.veripass.example.com/ns#",
      },
    ],
    "@type": ["DigitalProductPassport", "espr:ProductPassport"],
    id: input.digitalLinkUrl,
    "VERIPASS:passportId": input.id,
    "VERIPASS:status": input.status,
    "gs1:gtin": input.gtin,
    "gs1:hasBatchLotNumber": input.batchNo,
    product: {
      "@type": "Product",
      name: [
        { "@language": "tr", "@value": input.productNameTr },
        { "@language": "en", "@value": input.productNameEn },
      ],
      "espr:cnCode": input.cnCode,
      "espr:sector": input.sector,
    },
    manufacturer: {
      "@type": "Organization",
      name: input.manufacturerName,
      addressCountry: input.manufacturerCountry,
      "VERIPASS:facility": input.facilityMasked ? "MASKED_BY_TRADE_SECRET_POLICY" : (input.facilityName ?? null),
    },
    sustainability: {
      "espr:carbonFootprint": {
        value: input.embeddedTco2PerT,
        unitCode: "tCO2e/t",
        verified: input.carbonVerified,
        assuranceStandard: input.carbonVerified ? "KGK GDS 3000 / ISO 14064-3" : null,
      },
      "espr:recycledContentPercentage": input.recycledContentPct,
      "espr:materialComposition": input.composition.map((c) => ({
        materialTr: c.material,
        materialEn: c.materialEn ?? c.material,
        percentage: c.pct,
      })),
    },
    cryptographicProof: {
      algorithm: "SHA-256",
      payloadHash: input.payloadHash,
      productionDate: input.productionDate ?? null,
      publishedAt: input.publishedAt ?? null,
    },
  };
}
