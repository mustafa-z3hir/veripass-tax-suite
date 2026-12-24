/**
 * Kriptografik Denetim İzi — Prisma ile ekleme ve doğrulama (yalnızca sunucu / seed betikleri).
 * Not: seed (tsx) tarafından da kullanıldığı için "server-only" paketi import edilmez.
 * AuditLog'a yazmanın TEK yetkili yolu `appendAuditLog()`'dur (ARCHITECTURE.md Kural 2).
 */
import { Prisma, type PrismaClient } from "@prisma/client";
import { buildEntry, verifyChain, type ChainVerificationResult, type LedgerEntry } from "./ledger";

export type ActorMode = "CORPORATE_MODE" | "ASSURANCE_AUDIT_MODE" | "SUPPLIER" | "SYSTEM";

export interface AppendAuditInput {
  tenantId: string;
  actorId: string;
  actorMode: ActorMode;
  action: string;
  entityType: string;
  entityId: string;
  payload: Prisma.InputJsonValue;
  /** Test/seed için deterministik zaman; verilmezse şimdiki zaman */
  createdAt?: Date;
}

type Db = PrismaClient | Prisma.TransactionClient;

async function appendWithin(db: Db, input: AppendAuditInput) {
  const head = await db.auditLog.findFirst({
    where: { tenantId: input.tenantId },
    orderBy: { seq: "desc" },
    select: { seq: true, hash: true },
  });
  // DB zaman damgası milisaniye hassasiyetindedir; hash ile birebir eşleşmesi için ms'e yuvarla
  const createdAt = new Date(Math.floor((input.createdAt ?? new Date()).getTime()));
  const entry = buildEntry(head, {
    tenantId: input.tenantId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    createdAt,
    payload: input.payload,
  });
  return db.auditLog.create({
    data: {
      tenantId: entry.tenantId,
      seq: entry.seq,
      actorId: input.actorId,
      actorMode: input.actorMode,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      payload: input.payload,
      payloadHash: entry.payloadHash,
      previousHash: entry.previousHash,
      hash: entry.hash,
      createdAt,
    },
  });
}

function isRetryable(e: unknown) {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2002" || e.code === "P2034")
  );
}

/**
 * Zincire yeni halka ekler. `(tenantId, seq)` benzersizlik kısıtı eşzamanlı yazımlarda
 * çatallanmayı engeller; çakışmada en fazla 5 kez yeniden denenir.
 * Bir transaction içinden çağrılıyorsa `tx` verin (yeniden deneme çağıranın sorumluluğundadır).
 */
export async function appendAuditLog(
  prisma: PrismaClient,
  input: AppendAuditInput,
  opts: { tx?: Prisma.TransactionClient } = {},
) {
  if (opts.tx) return appendWithin(opts.tx, input);
  let lastErr: unknown;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction((tx) => appendWithin(tx, input), {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      });
    } catch (e) {
      lastErr = e;
      if (!isRetryable(e)) throw e;
    }
  }
  throw lastErr;
}

/** Tenant zincirinin tamamını DB'den okuyup bağımsız olarak yeniden hesaplar. */
export async function verifyTenantChain(
  prisma: PrismaClient,
  tenantId: string,
): Promise<ChainVerificationResult & { verifiedAt: string }> {
  const rows = await prisma.auditLog.findMany({ where: { tenantId }, orderBy: { seq: "asc" } });
  const entries: LedgerEntry[] = rows.map((r) => ({
    tenantId: r.tenantId,
    seq: r.seq,
    previousHash: r.previousHash,
    payloadHash: r.payloadHash,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    createdAt: r.createdAt,
    payload: r.payload,
    hash: r.hash,
  }));
  return { ...verifyChain(entries, tenantId), verifiedAt: new Date().toISOString() };
}
