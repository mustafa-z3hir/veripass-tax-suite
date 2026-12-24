import { describe, expect, it } from "vitest";
import { buildDigitalLinkPath, generateDppQrSvg, isValidGtin } from "@/lib/dpp/gs1";
import { buildDppJsonLd } from "@/lib/dpp/jsonld";
import { assertCan, can } from "@/lib/rbac";

describe("DPP (GS1 Digital Link & JSON-LD) ve Mod A/B RBAC", () => {
  it("GS1 GTIN kontrol hanesini (Mod 10) doğrular", () => {
    expect(isValidGtin("08690001000011")).toBe(true);
    expect(isValidGtin("08690001000028")).toBe(true);
    expect(isValidGtin("08690002000010")).toBe(true);
    expect(isValidGtin("08690001000019")).toBe(false);
  });

  it("GS1 Digital Link URI ve SVG QR üretir", async () => {
    const path = buildDigitalLinkPath("08690001000012", "LOT-2026-03A");
    expect(path).toBe("/dpp/01/08690001000012/10/LOT-2026-03A");

    const svg = await generateDppQrSvg(`https://complyos.veripass.example.com${path}`);
    expect(svg).toContain("<svg");
  });

  it("W3C JSON-LD çıktısında TR/EN etiketleri ve gizlenmiş tesis kuralını uygular", () => {
    const jsonld = buildDppJsonLd({
      id: "dpp_1",
      digitalLinkUrl: "https://complyos.veripass.example.com/dpp/01/08690001000012/10/LOT-1",
      gtin: "08690001000012",
      batchNo: "LOT-1",
      status: "PUBLISHED",
      productNameTr: "Şasi Sacı",
      productNameEn: "Chassis Steel",
      cnCode: "72083900",
      sector: "IRON_STEEL",
      manufacturerName: "Anadolu Metal",
      manufacturerCountry: "TR",
      facilityName: "Gebze OSB",
      facilityMasked: true,
      embeddedTco2PerT: 1.68,
      carbonVerified: true,
      recycledContentPct: 28,
      composition: [{ material: "Demir", materialEn: "Iron", pct: 98.4 }],
      payloadHash: "abc123",
    });

    expect(jsonld["gs1:gtin"]).toBe("08690001000012");
    expect(jsonld.manufacturer["VERIPASS:facility"]).toBe("MASKED_BY_TRADE_SECRET_POLICY");
    expect(jsonld.product.name).toHaveLength(2);
  });

  it("Mod B (ASSURANCE_AUDIT_MODE) kurumsal veri değiştiremez", () => {
    expect(can("CORPORATE_MODE", "INVOICE_INGEST")).toBe(true);
    expect(can("CORPORATE_MODE", "ASSURANCE_FINDING_WRITE")).toBe(false);

    expect(can("ASSURANCE_AUDIT_MODE", "DATA_READ")).toBe(true);
    expect(can("ASSURANCE_AUDIT_MODE", "AUDIT_VERIFY_CHAIN")).toBe(true);
    expect(can("ASSURANCE_AUDIT_MODE", "ASSURANCE_FINDING_WRITE")).toBe(true);
    expect(can("ASSURANCE_AUDIT_MODE", "INVOICE_INGEST")).toBe(false);
    expect(can("ASSURANCE_AUDIT_MODE", "CALCULATION_RUN")).toBe(false);
    expect(() => assertCan("ASSURANCE_AUDIT_MODE", "DPP_MANAGE")).toThrow();
  });
});
