import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { classifyLine, parseUblInvoice } from "@/lib/domain/ubl";

const samplesDir = join(__dirname, "..", "samples");

describe("GİB UBL-TR XML Parser & Sınıflandırıcı", () => {
  it("örnek elektrik faturasını ayrıştırır ve KWH -> MWh normalize eder", () => {
    const xml = readFileSync(join(samplesDir, "elektrik_faturasi_ubl.xml"), "utf8");
    const parsed = parseUblInvoice(xml);

    expect(parsed.invoiceId).toBe("ELK2026000048291");
    expect(parsed.supplierVkn).toBe("6120458912");
    expect(parsed.customerVkn).toBe("1234567890");
    expect(parsed.lines).toHaveLength(2);

    const l1 = parsed.lines[0];
    expect(l1.category).toBe("ELECTRICITY");
    expect(l1.normalizedQuantity).toBe(250);
    expect(l1.normalizedUnit).toBe("MWh");
    expect(l1.needsReview).toBe(false);

    const l2 = parsed.lines[1];
    expect(l2.category).toBe("OTHER");
    expect(l2.needsReview).toBe(false);
  });

  it("örnek çelik faturasını ayrıştırır ve GTİP eksik satırı insan onayına düşürür", () => {
    const xml = readFileSync(join(samplesDir, "celik_hammadde_ubl.xml"), "utf8");
    const parsed = parseUblInvoice(xml);

    expect(parsed.invoiceId).toBe("CLK2026000019402");
    expect(parsed.currency).toBe("EUR");
    expect(parsed.lines).toHaveLength(2);

    const l1 = parsed.lines[0];
    expect(l1.gtip).toBe("72083900");
    expect(l1.category).toBe("CBAM_RAW_MATERIAL");
    expect(l1.normalizedQuantity).toBe(150);
    expect(l1.normalizedUnit).toBe("t");
    expect(l1.needsReview).toBe(false);

    const l2 = parsed.lines[1];
    expect(l2.gtip).toBeUndefined();
    expect(l2.category).toBe("CBAM_RAW_MATERIAL");
    expect(l2.normalizedQuantity).toBe(15);
    expect(l2.needsReview).toBe(true);
  });

  it("doğalgaz ve motorin satırlarını doğru sınıflandırır", () => {
    const gas = classifyLine({
      description: "Sanayi Doğalgaz Tüketimi",
      unitCode: "SM3",
      quantity: 5000,
    });
    expect(gas.category).toBe("NATURAL_GAS");
    expect(gas.normalizedQuantity).toBe(5000);

    const diesel = classifyLine({
      description: "Euro Diesel Motorin",
      unitCode: "LTR",
      quantity: 1200,
    });
    expect(diesel.category).toBe("DIESEL");
    expect(diesel.normalizedUnit).toBe("L");
  });

  it("geçersiz XML kökü için hata fırlatır", () => {
    expect(() => parseUblInvoice("<NotAnInvoice><ID>1</ID></NotAnInvoice>")).toThrow();
  });
});
