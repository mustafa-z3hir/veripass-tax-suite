/**
 * Çift Modlu Bağımsızlık Mimarisi (ARCHITECTURE.md Kural 3).
 *
 * CORPORATE_MODE (Mod A): Kurumsal danışmanlık / ihracatçı çalışma alanı.
 * ASSURANCE_AUDIT_MODE (Mod B): Bağımsız Güvence Denetimi (KGK GDS 3000 / 3410) —
 *   kurumsal veriyi ASLA değiştiremez (salt-okunur + örnekleme + bulgu/CAPA).
 */

export type AccessMode = "CORPORATE_MODE" | "ASSURANCE_AUDIT_MODE";

export type Permission =
  | "DATA_READ"
  | "INVOICE_INGEST"
  | "INVOICE_REVIEW"
  | "CALCULATION_RUN"
  | "CBAM_EXPORT"
  | "DPP_MANAGE"
  | "SUPPLIER_INVITE"
  | "SUPPLIER_SUBMISSION_REVIEW"
  | "AUDIT_VERIFY_CHAIN"
  | "ASSURANCE_SAMPLE"
  | "ASSURANCE_FINDING_WRITE";

const MODE_PERMISSIONS: Record<AccessMode, ReadonlySet<Permission>> = {
  CORPORATE_MODE: new Set<Permission>([
    "DATA_READ",
    "INVOICE_INGEST",
    "INVOICE_REVIEW",
    "CALCULATION_RUN",
    "CBAM_EXPORT",
    "DPP_MANAGE",
    "SUPPLIER_INVITE",
    "SUPPLIER_SUBMISSION_REVIEW",
    "AUDIT_VERIFY_CHAIN",
  ]),
  ASSURANCE_AUDIT_MODE: new Set<Permission>([
    "DATA_READ",
    "AUDIT_VERIFY_CHAIN",
    "ASSURANCE_SAMPLE",
    "ASSURANCE_FINDING_WRITE",
  ]),
};

export function can(mode: AccessMode, permission: Permission): boolean {
  return MODE_PERMISSIONS[mode].has(permission);
}

export function assertCan(mode: AccessMode, permission: Permission): void {
  if (!can(mode, permission)) {
    throw new Error(
      `Yetki reddedildi: ${mode} modunda '${permission}' işlemi yapılamaz (GDS 3000 bağımsızlık kuralı).`,
    );
  }
}
