import { describe, expect, it } from "vitest";
import {
  GENESIS_HASH,
  buildEntry,
  canonicalJson,
  verifyChain,
  type LedgerEntry,
} from "@/lib/audit/ledger";

describe("AuditLog SHA-256 Hash Zinciri", () => {
  it("canonicalJson nesne anahtarlarını sıralar ve undefined alanları atlar", () => {
    const a = canonicalJson({ b: 2, a: 1, c: undefined, nested: { y: true, x: "ok" } });
    const b = canonicalJson({ nested: { x: "ok", y: true }, a: 1, b: 2 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":1,"b":2,"nested":{"x":"ok","y":true}}');
  });

  it("3 halkalık geçerli zinciri doğrular", () => {
    const t0 = new Date("2026-04-10T09:00:00.000Z");
    const e1 = buildEntry(null, {
      tenantId: "t1",
      action: "DOCUMENT.INGESTED",
      entityType: "Document",
      entityId: "d1",
      createdAt: t0,
      payload: { fileName: "fatura.xml", sha256: "abc" },
    });
    expect(e1.seq).toBe(1);
    expect(e1.previousHash).toBe(GENESIS_HASH);

    const e2 = buildEntry(e1, {
      tenantId: "t1",
      action: "INVOICE_LINE.CLASSIFIED",
      entityType: "InvoiceLine",
      entityId: "l1",
      createdAt: new Date(t0.getTime() + 1000),
      payload: { qty: 250, unit: "MWh" },
    });
    const e3 = buildEntry(e2, {
      tenantId: "t1",
      action: "CALCULATION.CBAM_COST",
      entityType: "CalculationRun",
      entityId: "c1",
      createdAt: new Date(t0.getTime() + 2000),
      payload: { netCostEur: 12450.5 },
    });

    const res = verifyChain([e1, e2, e3], "t1");
    expect(res.valid).toBe(true);
    expect(res.checked).toBe(3);
    expect(res.headHash).toBe(e3.hash);
  });

  it("payload kurcalandığında PAYLOAD_TAMPERED yakalar", () => {
    const t0 = new Date("2026-04-10T09:00:00.000Z");
    const e1 = buildEntry(null, {
      tenantId: "t1",
      action: "CALCULATION.CBAM_COST",
      entityType: "CalculationRun",
      entityId: "c1",
      createdAt: t0,
      payload: { netCostEur: 12450.5 },
    });
    const tampered: LedgerEntry = { ...e1, payload: { netCostEur: 100.0 } };
    const res = verifyChain([tampered], "t1");
    expect(res.valid).toBe(false);
    expect(res.brokenAt?.reason).toBe("PAYLOAD_TAMPERED");
    expect(res.brokenAt?.seq).toBe(1);
  });

  it("zincirde sıra atlandığında SEQ_GAP yakalar", () => {
    const t0 = new Date("2026-04-10T09:00:00.000Z");
    const e1 = buildEntry(null, {
      tenantId: "t1",
      action: "A",
      entityType: "X",
      entityId: "1",
      createdAt: t0,
      payload: { ok: true },
    });
    const e2 = buildEntry(e1, {
      tenantId: "t1",
      action: "B",
      entityType: "X",
      entityId: "2",
      createdAt: t0,
      payload: { ok: true },
    });
    const e3 = buildEntry(e2, {
      tenantId: "t1",
      action: "C",
      entityType: "X",
      entityId: "3",
      createdAt: t0,
      payload: { ok: true },
    });
    const res = verifyChain([e1, e3], "t1");
    expect(res.valid).toBe(false);
    expect(res.brokenAt?.reason).toBe("SEQ_GAP");
  });
});
