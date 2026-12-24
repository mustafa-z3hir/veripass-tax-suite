/**
 * Kriptografik Denetim İzi — SAF (pure) hash fonksiyonları.
 *
 * ARCHITECTURE.md Kural 2: Her belge, e-Fatura satırı ve hesaplama sonucu tenant bazlı
 * SHA-256 hash zincirine yazılır. Bu dosya DB'den bağımsızdır; hem sunucu hem
 * test hem de bağımsız denetçi doğrulama aracı tarafından kullanılır.
 *
 *   payloadHash = SHA256(canonicalJson(payload))
 *   hash        = SHA256("v1|tenantId|seq|previousHash|payloadHash|action|entityType|entityId|createdAtISO")
 */
import { createHash } from "node:crypto";

export const HASH_ALGO_VERSION = "v1" as const;
export const GENESIS_HASH = "0".repeat(64);

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

/**
 * Deterministik (kanonik) JSON: nesne anahtarları sıralı, boşluksuz.
 * `undefined` alanlar atlanır, Date → ISO string, NaN/Infinity reddedilir.
 * (RFC 8785 JCS'ye yakın, MVP için yeterli alt küme.)
 */
export function canonicalJson(value: unknown): string {
  return serialize(value);
}

function serialize(v: unknown): string {
  if (v === null) return "null";
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  switch (typeof v) {
    case "string":
      return JSON.stringify(v);
    case "boolean":
      return v ? "true" : "false";
    case "number":
      if (!Number.isFinite(v)) throw new Error(`Kanonik JSON sonlu olmayan sayı içeremez: ${v}`);
      return JSON.stringify(Object.is(v, -0) ? 0 : v);
    case "bigint":
      return JSON.stringify(v.toString());
    case "object": {
      if (Array.isArray(v)) return `[${v.map((x) => (x === undefined ? "null" : serialize(x))).join(",")}]`;
      const obj = v as Record<string, unknown>;
      const keys = Object.keys(obj)
        .filter((k) => obj[k] !== undefined)
        .sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${serialize(obj[k])}`).join(",")}}`;
    }
    default:
      throw new Error(`Kanonik JSON desteklenmeyen tür: ${typeof v}`);
  }
}

export function payloadHash(payload: unknown): string {
  return sha256Hex(canonicalJson(payload));
}

export interface ChainLinkInput {
  tenantId: string;
  seq: number;
  previousHash: string;
  payloadHash: string;
  action: string;
  entityType: string;
  entityId: string;
  createdAt: Date | string;
}

export function computeEntryHash(e: ChainLinkInput): string {
  const createdAtIso = typeof e.createdAt === "string" ? new Date(e.createdAt).toISOString() : e.createdAt.toISOString();
  const material = [
    HASH_ALGO_VERSION,
    e.tenantId,
    String(e.seq),
    e.previousHash,
    e.payloadHash,
    e.action,
    e.entityType,
    e.entityId,
    createdAtIso,
  ].join("|");
  return sha256Hex(material);
}

export interface LedgerEntry extends ChainLinkInput {
  payload: unknown;
  hash: string;
}

/** Yeni zincir halkası üretir (DB'ye yazmadan önce). */
export function buildEntry(
  prev: Pick<LedgerEntry, "seq" | "hash"> | null,
  input: Omit<ChainLinkInput, "seq" | "previousHash" | "payloadHash"> & { payload: unknown },
): LedgerEntry {
  const seq = prev ? prev.seq + 1 : 1;
  const previousHash = prev ? prev.hash : GENESIS_HASH;
  const pHash = payloadHash(input.payload);
  const link: ChainLinkInput = {
    tenantId: input.tenantId,
    seq,
    previousHash,
    payloadHash: pHash,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    createdAt: input.createdAt,
  };
  return { ...link, payload: input.payload, hash: computeEntryHash(link) };
}

export type ChainBreakReason =
  | "SEQ_GAP"
  | "PREVIOUS_HASH_MISMATCH"
  | "PAYLOAD_TAMPERED"
  | "ENTRY_HASH_MISMATCH"
  | "TENANT_MISMATCH";

export interface ChainVerificationResult {
  valid: boolean;
  checked: number;
  headHash: string;
  brokenAt?: { seq: number; reason: ChainBreakReason; expected: string; actual: string };
}

/**
 * Bir tenant zincirini baştan sona doğrular (seq artan sırada verilmelidir).
 * Herhangi bir satırın payload'ı, hash'i veya sırası değişmişse ilk kırılma noktası raporlanır.
 */
export function verifyChain(entries: LedgerEntry[], tenantId?: string): ChainVerificationResult {
  let prevHash = GENESIS_HASH;
  let expectedSeq = 1;
  for (const e of entries) {
    if (tenantId && e.tenantId !== tenantId) {
      return fail(e.seq, "TENANT_MISMATCH", tenantId, e.tenantId, entries.length);
    }
    if (e.seq !== expectedSeq) return fail(e.seq, "SEQ_GAP", String(expectedSeq), String(e.seq), expectedSeq - 1, prevHash);
    if (e.previousHash !== prevHash) return fail(e.seq, "PREVIOUS_HASH_MISMATCH", prevHash, e.previousHash, expectedSeq - 1, prevHash);
    const recomputedPayload = payloadHash(e.payload);
    if (recomputedPayload !== e.payloadHash) {
      return fail(e.seq, "PAYLOAD_TAMPERED", recomputedPayload, e.payloadHash, expectedSeq - 1, prevHash);
    }
    const recomputed = computeEntryHash(e);
    if (recomputed !== e.hash) return fail(e.seq, "ENTRY_HASH_MISMATCH", recomputed, e.hash, expectedSeq - 1, prevHash);
    prevHash = e.hash;
    expectedSeq++;
  }
  return { valid: true, checked: entries.length, headHash: prevHash };

  function fail(
    seq: number,
    reason: ChainBreakReason,
    expected: string,
    actual: string,
    checked: number,
    head = GENESIS_HASH,
  ): ChainVerificationResult {
    return { valid: false, checked, headHash: head, brokenAt: { seq, reason, expected, actual } };
  }
}
