/**
 * GİB e-Fatura / e-İrsaliye (UBL-TR 1.2) ayrıştırıcı ve faaliyet verisi sınıflandırıcı.
 * Deterministik kurallarla çalışır; eşleşmeyen veya düşük güvenli satırlar
 * insan onayı kuyruğuna düşer.
 */
import { XMLParser } from "fast-xml-parser";
import { isCbamGoods } from "./factors";

export type ActivityCategory =
  | "ELECTRICITY"
  | "NATURAL_GAS"
  | "DIESEL"
  | "CBAM_RAW_MATERIAL"
  | "OTHER";

export interface ParsedLine {
  lineId: string;
  description: string;
  quantity: number;
  unitCode: string;
  amount: number;
  currency: string;
  gtip?: string;
  category: ActivityCategory;
  /** Normalize edilmiş miktar: MWh, Sm3, litre veya ton */
  normalizedQuantity: number;
  normalizedUnit: "MWh" | "Sm3" | "L" | "t" | "-";
  confidence: number;
  needsReview: boolean;
  reason: string;
}

export interface ParsedInvoice {
  invoiceId: string;
  uuid?: string;
  issueDate: string;
  profileId?: string;
  supplierName: string;
  supplierVkn: string;
  customerName: string;
  customerVkn: string;
  currency: string;
  payableAmount: number;
  lines: ParsedLine[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  textNodeName: "#text",
  parseTagValue: false,
  isArray: (name) => ["InvoiceLine", "DespatchLine", "PartyIdentification"].includes(name),
});

type Node = Record<string, unknown> | string | undefined;

function text(n: unknown): string {
  if (n === undefined || n === null) return "";
  if (typeof n === "string" || typeof n === "number") return String(n).trim();
  if (typeof n === "object" && "#text" in (n as Record<string, unknown>)) {
    return String((n as Record<string, unknown>)["#text"]).trim();
  }
  return "";
}

function attr(n: unknown, name: string): string {
  if (n && typeof n === "object") return String((n as Record<string, unknown>)[`@_${name}`] ?? "");
  return "";
}

function num(n: unknown): number {
  const v = parseFloat(text(n).replace(",", "."));
  return Number.isFinite(v) ? v : 0;
}

function get(obj: unknown, ...path: string[]): Node {
  let cur: unknown = obj;
  for (const p of path) {
    if (cur && typeof cur === "object") cur = (cur as Record<string, unknown>)[p];
    else return undefined;
  }
  return cur as Node;
}

function partyInfo(party: unknown) {
  const ids = (get(party, "PartyIdentification") as unknown as unknown[]) ?? [];
  let vkn = "";
  for (const pid of ids) {
    const idNode = get(pid, "ID");
    const scheme = attr(idNode, "schemeID");
    if (scheme === "VKN" || scheme === "TCKN") vkn = text(idNode);
  }
  const name =
    text(get(party, "PartyName", "Name")) ||
    [text(get(party, "Person", "FirstName")), text(get(party, "Person", "FamilyName"))]
      .filter(Boolean)
      .join(" ");
  return { vkn, name };
}

const norm = (s: string) =>
  s
    .toLocaleLowerCase("tr-TR")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");

/** Bir fatura satırını faaliyet kategorisine deterministik kurallarla sınıflandırır */
export function classifyLine(input: {
  description: string;
  unitCode: string;
  quantity: number;
  gtip?: string;
}): Pick<ParsedLine, "category" | "normalizedQuantity" | "normalizedUnit" | "confidence" | "reason"> {
  const d = norm(input.description);
  const u = input.unitCode.toUpperCase();
  const q = input.quantity;

  // Elektrik
  if (u === "KWH" || u === "MWH" || /elektrik|aktif enerji|electricity/.test(d)) {
    if (u === "KWH") return { category: "ELECTRICITY", normalizedQuantity: q / 1000, normalizedUnit: "MWh", confidence: 0.98, reason: "Birim KWH" };
    if (u === "MWH") return { category: "ELECTRICITY", normalizedQuantity: q, normalizedUnit: "MWh", confidence: 0.98, reason: "Birim MWH" };
    return { category: "ELECTRICITY", normalizedQuantity: 0, normalizedUnit: "MWh", confidence: 0.4, reason: `Açıklama elektrik fakat birim tanınmadı (${u})` };
  }
  // Doğalgaz
  if (/dogalgaz|dogal gaz|natural gas/.test(d) || u === "SM3") {
    if (u === "MTQ" || u === "SM3") return { category: "NATURAL_GAS", normalizedQuantity: q, normalizedUnit: "Sm3", confidence: u === "SM3" ? 0.97 : 0.9, reason: "Doğalgaz + hacim birimi" };
    return { category: "NATURAL_GAS", normalizedQuantity: 0, normalizedUnit: "Sm3", confidence: 0.4, reason: `Doğalgaz fakat birim tanınmadı (${u})` };
  }
  // Motorin
  if (/motorin|diesel|dizel/.test(d)) {
    if (u === "LTR") return { category: "DIESEL", normalizedQuantity: q, normalizedUnit: "L", confidence: 0.95, reason: "Motorin + litre" };
    return { category: "DIESEL", normalizedQuantity: 0, normalizedUnit: "L", confidence: 0.4, reason: `Motorin fakat birim tanınmadı (${u})` };
  }
  // CBAM hammaddesi (GTİP ile)
  if (isCbamGoods(input.gtip)) {
    if (u === "TNE") return { category: "CBAM_RAW_MATERIAL", normalizedQuantity: q, normalizedUnit: "t", confidence: 0.96, reason: `GTİP ${input.gtip} CBAM kapsamında` };
    if (u === "KGM") return { category: "CBAM_RAW_MATERIAL", normalizedQuantity: q / 1000, normalizedUnit: "t", confidence: 0.96, reason: `GTİP ${input.gtip} CBAM kapsamında` };
    return { category: "CBAM_RAW_MATERIAL", normalizedQuantity: 0, normalizedUnit: "t", confidence: 0.5, reason: `CBAM GTİP fakat kütle birimi yok (${u})` };
  }
  // Açıklamadan çelik/alüminyum tahmini — GTİP yoksa onaya düşer
  if (/celik|sac|rulo|kutuk|aluminyum|steel|alumin/.test(d) && (u === "TNE" || u === "KGM")) {
    return { category: "CBAM_RAW_MATERIAL", normalizedQuantity: u === "TNE" ? q : q / 1000, normalizedUnit: "t", confidence: 0.6, reason: "Açıklamadan metal tahmini — GTİP eksik" };
  }
  return { category: "OTHER", normalizedQuantity: 0, normalizedUnit: "-", confidence: 0.9, reason: "Emisyon ilişkili değil" };
}

export const REVIEW_THRESHOLD = 0.8;

export function parseUblInvoice(xml: string): ParsedInvoice {
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml);
  } catch (e) {
    throw new Error(`XML ayrıştırılamadı: ${(e as Error).message}`);
  }
  const root = (doc.Invoice ?? doc.DespatchAdvice) as Record<string, unknown> | undefined;
  if (!root) throw new Error("Geçerli bir UBL-TR Invoice veya DespatchAdvice kökü bulunamadı");

  const supplier = partyInfo(get(root, "AccountingSupplierParty", "Party") ?? get(root, "DespatchSupplierParty", "Party"));
  const customer = partyInfo(get(root, "AccountingCustomerParty", "Party") ?? get(root, "DeliveryCustomerParty", "Party"));
  const currency = text(get(root, "DocumentCurrencyCode")) || "TRY";

  const rawLines = ((root.InvoiceLine ?? root.DespatchLine) as unknown[]) ?? [];
  const lines: ParsedLine[] = rawLines.map((l, idx) => {
    const qtyNode = get(l, "InvoicedQuantity") ?? get(l, "DeliveredQuantity");
    const quantity = num(qtyNode);
    const unitCode = attr(qtyNode, "unitCode") || "C62";
    const description = text(get(l, "Item", "Name")) || text(get(l, "Item", "Description"));
    const gtipRaw =
      text(get(l, "Item", "CommodityClassification", "ItemClassificationCode")) ||
      text(get(l, "Item", "AdditionalItemIdentification", "ID"));
    const gtip = gtipRaw ? gtipRaw.replace(/\D/g, "") : undefined;
    const amountNode = get(l, "LineExtensionAmount");
    const cls = classifyLine({ description, unitCode, quantity, gtip });
    return {
      lineId: text(get(l, "ID")) || String(idx + 1),
      description,
      quantity,
      unitCode,
      amount: num(amountNode),
      currency: attr(amountNode, "currencyID") || currency,
      gtip,
      ...cls,
      needsReview: cls.category !== "OTHER" && cls.confidence < REVIEW_THRESHOLD,
    };
  });

  const invoiceId = text(get(root, "ID"));
  if (!invoiceId) throw new Error("Fatura numarası (cbc:ID) bulunamadı");

  return {
    invoiceId,
    uuid: text(get(root, "UUID")) || undefined,
    issueDate: text(get(root, "IssueDate")),
    profileId: text(get(root, "ProfileID")) || undefined,
    supplierName: supplier.name,
    supplierVkn: supplier.vkn,
    customerName: customer.name,
    customerVkn: customer.vkn,
    currency,
    payableAmount: num(get(root, "LegalMonetaryTotal", "PayableAmount")),
    lines,
  };
}
