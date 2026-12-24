"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Calculator,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FileUp,
  Globe,
  Landmark,
  Lock,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { TaxSuitePanel, type TaxSuiteData } from "@/components/TaxSuitePanel";
import { MESSAGES, type Locale } from "@/i18n/messages";

type TabKey = "overview" | "invoices" | "cbam" | "taxes" | "dpp" | "suppliers" | "assurance";

interface DashboardPayload {
  session: {
    tenant: { id: string; slug: string; legalName: string; vkn: string; city: string; sector: string };
    user: { id: string; email: string; fullName: string; title: string | null };
    mode: "CORPORATE_MODE" | "ASSURANCE_AUDIT_MODE";
    role: string;
    locale: Locale;
  };
  kpis: {
    totalNetCbamEur: number;
    totalSavingsEur: number;
    totalEmbeddedTco2: number;
    pendingReviewCount: number;
    publishedDppCount: number;
    openFindingsCount: number;
    auditLogCount: number;
  };
  taxSuite: TaxSuiteData;
  facilities: Array<{ id: string; name: string; city: string; unLocode: string | null; inTrEts: boolean }>;
  facilityEmissions: {
    directTco2: number;
    indirectTco2: number;
    breakdown: { naturalGasTco2: number; dieselTco2: number; processTco2: number; electricityTco2: number };
    factorVersion: string;
  };
  products: Array<{
    id: string;
    sku: string;
    nameTr: string;
    nameEn: string;
    cnCode: string;
    gtin: string | null;
    annualProductionT: number;
    annualEuExportT: number;
    see: { directSeeTco2PerT: number; indirectSeeTco2PerT: number; precursorSeeTco2PerT: number; totalSeeTco2PerT: number };
    cost: {
      embeddedTco2: number;
      grossCbamCostEur: number;
      article9DeductionEur: number;
      netCbamCostEur: number;
      defaultScenario: { defaultSeeTco2PerT: number | null; netCbamCostEur: number };
      savingsVsDefaultEur: number;
    };
  }>;
  suppliers: Array<{ id: string; legalName: string; vkn: string | null; materialName: string | null; cnCode: string | null }>;
  invoices: Array<{
    id: string;
    invoiceNo: string;
    uuid: string | null;
    profileId: string | null;
    issueDate: string;
    supplierName: string;
    supplierVkn: string;
    customerName: string;
    customerVkn: string;
    currency: string;
    payableAmount: number;
    document?: { fileName: string; sha256: string; content: string | null };
    lines: Array<{
      id: string;
      lineNo: string;
      description: string;
      quantity: number;
      unitCode: string;
      amount: number;
      currency: string;
      cnCode: string | null;
      category: string;
      normalizedQuantity: number;
      normalizedUnit: string;
      confidence: number;
      classifierReason: string;
      reviewStatus: string;
    }>;
  }>;
  tsrs2: {
    periodYear: number;
    scope1Tco2e: number;
    scope2LocationBasedTco2e: number;
    scope3Category1Tco2e: number;
    totalGhgTco2e: number;
    renewableElectricitySharePct: number;
    financialRisk: { netCarbonCostRiskEur: number; savingsVsDefaultEur: number };
  };
  engagements: Array<{
    id: string;
    code: string;
    standard: string;
    level: string;
    periodYear: number;
    scope: string;
    status: string;
  }>;
  findings: Array<{
    id: string;
    severity: string;
    title: string;
    description: string;
    capaAction: string | null;
    status: string;
    createdAt: string;
    author: { fullName: string };
  }>;
  recentAudits: Array<{
    id: string;
    seq: number;
    action: string;
    entityType: string;
    entityId: string;
    actorMode: string;
    hash: string;
    createdAt: string;
  }>;
}

interface DppWithQr {
  id: string;
  gtin: string;
  batchNo: string;
  digitalLinkPath: string;
  status: string;
  embeddedTco2PerT: number | null;
  carbonVerified: boolean;
  recycledContentPct: number | null;
  payloadHash: string | null;
  qrSvg: string;
  product: { nameTr: string; nameEn: string; sku: string; cnCode: string };
}

interface SupplierTokenItem {
  id: string;
  tokenPrefix: string;
  requestedCn: string | null;
  expiresAt: string;
  supplier: { id: string; legalName: string; materialName: string | null };
  submissions: Array<{
    id: string;
    cnCode: string | null;
    declaredSeeTco2PerT: number;
    tradeSecretShield: boolean;
    verificationNote: string | null;
    status: string;
  }>;
}

export function DashboardApp({
  initialTenants,
}: {
  initialTenants: Array<{ slug: string; legalName: string; sector: string }>;
}) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [dpps, setDpps] = useState<DppWithQr[]>([]);
  const [supplierTokens, setSupplierTokens] = useState<SupplierTokenItem[]>([]);
  const [locale, setLocale] = useState<Locale>("tr");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // CBAM Simülatör durumu
  const [euEts, setEuEts] = useState(85);
  const [trEts, setTrEts] = useState(25);
  const [trFree, setTrFree] = useState(0);
  const [simYear, setSimYear] = useState(2026);
  const [simResult, setSimResult] = useState<{
    totals: {
      grossCbamCostEur: number;
      article9DeductionEur: number;
      netCbamCostEur: number;
      defaultNetEur: number;
      savingsVsDefaultEur: number;
    };
    products: Array<{
      sku: string;
      nameTr: string;
      nameEn: string;
      cnCode: string;
      see: { totalSeeTco2PerT: number };
      cost: {
        netCbamCostEur: number;
        article9DeductionEur: number;
        defaultScenario: { netCbamCostEur: number };
        savingsVsDefaultEur: number;
      };
    }>;
  } | null>(null);

  // Audit Chain verify durumu
  const [chainVerify, setChainVerify] = useState<{
    valid: boolean;
    checked: number;
    headHash: string;
    verifiedAt: string;
  } | null>(null);

  // Tedarikçi yeni link
  const [newSupplierLink, setNewSupplierLink] = useState<string | null>(null);

  // Yeni DPP formu
  const [dppBatch, setDppBatch] = useState("LOT-2026-05C");
  const [dppProductId, setDppProductId] = useState("");

  // Yeni CAPA / Bulgu formu (Mod B)
  const [findingTitle, setFindingTitle] = useState("");
  const [findingDesc, setFindingDesc] = useState("");
  const [findingSeverity, setFindingSeverity] = useState<"OBSERVATION" | "MINOR" | "MAJOR">("MINOR");

  // Seçili fatura detayı
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [showRawXml, setShowRawXml] = useState(false);

  const t = MESSAGES[locale];

  const loadAll = useCallback(async () => {
    const [dashRes, dppRes, supRes] = await Promise.all([
      fetch("/api/dashboard").then((r) => r.json()),
      fetch("/api/dpp").then((r) => r.json()),
      fetch("/api/supplier/tokens").then((r) => r.json()),
    ]);
    if (dashRes.error) {
      setBanner({ type: "err", text: dashRes.error });
      return;
    }
    setData(dashRes);
    setLocale(dashRes.session?.locale ?? "tr");
    const validProd = dashRes.products?.some((p: { id: string }) => p.id === dppProductId);
    if (dashRes.products?.[0] && !validProd) {
      setDppProductId(dashRes.products[0].id);
    }
    if (dppRes.passports) setDpps(dppRes.passports);
    if (supRes.tokens) setSupplierTokens(supRes.tokens);
  }, [dppProductId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const switchSession = async (patch: {
    tenantSlug?: string;
    mode?: "CORPORATE_MODE" | "ASSURANCE_AUDIT_MODE";
    locale?: Locale;
  }) => {
    await fetch("/api/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    setChainVerify(null);
    setSimResult(null);
    setNewSupplierLink(null);
    setBanner(null);
    if (patch.mode === "ASSURANCE_AUDIT_MODE") {
      setTab("assurance");
    } else if (patch.mode === "CORPORATE_MODE" && tab === "assurance") {
      setTab("overview");
    }
    await loadAll();
  };

  const handleXmlUpload = async (file: File) => {
    setBusy(true);
    setBanner(null);
    try {
      const xmlContent = await file.text();
      const res = await fetch("/api/invoices/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileName: file.name, xmlContent }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setBanner({
        type: "ok",
        text: `${file.name} başarıyla ayrıştırıldı (${j.lines.length} satır) ve SHA-256 zincirine eklendi.`,
      });
      await loadAll();
    } catch (e) {
      setBanner({ type: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const handleReviewLine = async (lineId: string, decision: "APPROVED" | "REJECTED") => {
    const cnCode = decision === "APPROVED" ? "72283089" : undefined;
    const res = await fetch(`/api/invoices/lines/${lineId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, cnCode, reviewNote: "Kullanıcı tarafından doğrulandı" }),
    });
    const j = await res.json();
    if (!res.ok) setBanner({ type: "err", text: j.error });
    else {
      setBanner({ type: "ok", text: `Satır ${decision} olarak işlendi ve denetim izine yazıldı.` });
      await loadAll();
    }
  };

  const runSimulation = async (persist: boolean) => {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch("/api/cbam/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: simYear,
          euEtsPriceEur: euEts,
          trEtsPriceEur: trEts,
          trFreeAllocationShare: trFree / 100,
          persist,
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setSimResult(j);
      if (persist) {
        setBanner({ type: "ok", text: "Hesaplama çalıştırıldı ve AuditLog zincirine kaydedildi." });
        await loadAll();
      }
    } catch (e) {
      setBanner({ type: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const verifyAuditChain = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/audit/verify");
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);
      setChainVerify(j.verification);
    } catch (e) {
      setBanner({ type: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const createSupplierToken = async (supplierId: string) => {
    const res = await fetch("/api/supplier/tokens", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId,
        message: "2026 Q2 CBAM öncül madde emisyon beyanı talebi",
      }),
    });
    const j = await res.json();
    if (!res.ok) setBanner({ type: "err", text: j.error });
    else {
      setNewSupplierLink(j.uploadPath);
      await loadAll();
    }
  };

  const reviewSupplierSubmission = async (id: string, decision: "APPROVED" | "REJECTED") => {
    const res = await fetch(`/api/supplier/submissions/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    const j = await res.json();
    if (!res.ok) setBanner({ type: "err", text: j.error });
    else {
      setBanner({ type: "ok", text: `Tedarikçi beyanı ${decision} olarak güncellendi.` });
      await loadAll();
    }
  };

  const publishDpp = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = data?.products.find((p) => p.id === dppProductId);
    if (!prod) return;
    const res = await fetch("/api/dpp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: prod.id,
        batchNo: dppBatch,
        embeddedTco2PerT: prod.see.totalSeeTco2PerT,
        carbonVerified: false,
      }),
    });
    const j = await res.json();
    if (!res.ok) setBanner({ type: "err", text: j.error });
    else {
      setBanner({ type: "ok", text: `Yeni DPP yayınlandı: ${j.passport.digitalLinkPath}` });
      await loadAll();
    }
  };

  const createFinding = async (e: React.FormEvent) => {
    e.preventDefault();
    const eng = data?.engagements[0];
    if (!eng) return;
    const res = await fetch("/api/assurance/findings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        engagementId: eng.id,
        entityType: "CalculationRun",
        entityId: data?.products[0]?.id ?? "general",
        severity: findingSeverity,
        title: findingTitle,
        description: findingDesc,
      }),
    });
    const j = await res.json();
    if (!res.ok) setBanner({ type: "err", text: j.error });
    else {
      setFindingTitle("");
      setFindingDesc("");
      setBanner({ type: "ok", text: "Denetim bulgusu / CAPA kaydedildi ve hash zincirine eklendi." });
      await loadAll();
    }
  };

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        VERIPASS ComplyOS yükleniyor...
      </div>
    );
  }

  const isModB = data.session.mode === "ASSURANCE_AUDIT_MODE";
  const fmtEur = (n: number) =>
    new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-US", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(n);

  const scopeChartData = [
    {
      name: "Scope 1",
      tCO2e: Number(data.tsrs2.scope1Tco2e.toFixed(1)),
    },
    {
      name: "Scope 2",
      tCO2e: Number(data.tsrs2.scope2LocationBasedTco2e.toFixed(1)),
    },
    {
      name: "Scope 3 (Precursors)",
      tCO2e: Number(data.tsrs2.scope3Category1Tco2e.toFixed(1)),
    },
  ];

  const activeSimProducts = simResult?.products ?? data.products;
  const simChartData = activeSimProducts.map((p) => ({
    name: p.sku,
    [locale === "tr" ? "Net Gerçek CBAM (€)" : "Actual Net CBAM (€)"]: p.cost.netCbamCostEur,
    [locale === "tr" ? "AB Varsayılan Ceza (€)" : "EU Default Penalty (€)"]:
      p.cost.defaultScenario.netCbamCostEur,
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Üst Kurumsal Bar + Demo Switcher */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
              VP
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold text-slate-900">{t.brand}</span>
                <Badge variant="outline" className="font-mono text-[10px]">
                  VERIPASS MVP
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500">{t.subBrand}</p>
            </div>
          </div>

          {/* Demo Switcher & Dil */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
              <Building2 className="h-3.5 w-3.5 text-slate-500" />
              <select
                value={data.session.tenant.slug}
                onChange={(e) => void switchSession({ tenantSlug: e.target.value })}
                className="bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
              >
                {initialTenants.map((tn) => (
                  <option key={tn.slug} value={tn.slug}>
                    {tn.legalName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                onClick={() => void switchSession({ mode: "CORPORATE_MODE" })}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  !isModB ? "bg-white text-indigo-700 shadow-xs" : "text-slate-600"
                }`}
              >
                {t.modeA}
              </button>
              <button
                onClick={() => {
                  void switchSession({ mode: "ASSURANCE_AUDIT_MODE" });
                  setTab("assurance");
                }}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  isModB ? "bg-slate-900 text-white shadow-xs" : "text-slate-600"
                }`}
              >
                {t.modeB}
              </button>
            </div>

            {!isModB && (
              <Link
                href="/supplier-upload/demo-supplier-token-anadolu-2026"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
              >
                <ExternalLink className="h-3 w-3" />
                {t.supplierLink}
              </Link>
            )}

            <button
              onClick={() => void switchSession({ locale: locale === "tr" ? "en" : "tr" })}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Globe className="h-3.5 w-3.5" />
              {locale.toUpperCase()}
            </button>
          </div>
        </div>

        {/* Mod B Bağımsızlık Uyarı Şeridi */}
        {isModB && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900">
            <div className="mx-auto flex max-w-7xl items-center gap-2 font-medium">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              {t.readOnlyBanner}
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6">
        {/* Sekme Çubuğu — Mod A ve Mod B kesin olarak ayrılır */}
        <nav className="mb-6 flex flex-wrap gap-2">
          {(
            [
              { key: "overview", label: t.nav.overview, icon: TrendingDown, allowedInModA: true, allowedInModB: true },
              { key: "invoices", label: t.nav.invoices, icon: FileCode2, badge: data.kpis.pendingReviewCount, allowedInModA: true, allowedInModB: true },
              { key: "cbam", label: t.nav.cbam, icon: Calculator, allowedInModA: true, allowedInModB: false },
              { key: "taxes", label: t.nav.taxes, icon: Landmark, allowedInModA: true, allowedInModB: false },
              { key: "dpp", label: t.nav.dpp, icon: QrCode, allowedInModA: true, allowedInModB: false },
              { key: "suppliers", label: t.nav.suppliers, icon: Users, allowedInModA: true, allowedInModB: false },
              { key: "assurance", label: t.nav.assurance, icon: ShieldCheck, badge: data.kpis.openFindingsCount, allowedInModA: false, allowedInModB: true },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const allowed = isModB ? item.allowedInModB : item.allowedInModA;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                disabled={!allowed}
                title={!allowed ? (isModB ? "Mod B (Denetçi) modunda kapalıdır" : "Yalnızca Mod B (Bağımsız Denetçi) modunda açılır") : undefined}
                onClick={() => allowed && setTab(item.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  !allowed
                    ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 opacity-60"
                    : active
                      ? "cursor-pointer bg-slate-900 text-white shadow-xs"
                      : "cursor-pointer border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {!allowed ? <Lock className="h-3.5 w-3.5" /> : <Icon className="h-4 w-4" />}
                {item.label}
                {"badge" in item && item.badge > 0 && allowed && (
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.2 text-[10px] text-white">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {banner && (
          <div
            className={`mb-5 flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-medium ${
              banner.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="cursor-pointer underline">
              Kapat
            </button>
          </div>
        )}

        {/* ==================== 1. CFO KOKPİTİ & TSRS 2 ==================== */}
        {tab === "overview" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-emerald-200 bg-gradient-to-br from-emerald-600 to-teal-700 p-5 text-white">
                <p className="text-xs font-medium text-emerald-100">{t.kpi.savings}</p>
                <p className="mt-2 text-3xl font-bold">{fmtEur(data.kpis.totalSavingsEur)}</p>
                <p className="mt-1 text-[11px] text-emerald-100">{t.kpi.savingsSub}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-medium text-slate-500">{t.kpi.netCbam}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {fmtEur(data.kpis.totalNetCbamEur)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{t.kpi.netCbamSub}</p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-medium text-slate-500">{t.kpi.embedded}</p>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {data.kpis.totalEmbeddedTco2.toLocaleString("tr-TR")}{" "}
                  <span className="text-xs font-normal text-slate-500">tCO2e</span>
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Faktör Seti: {data.facilityEmissions.factorVersion}
                </p>
              </Card>
              <Card className="p-5">
                <p className="text-xs font-medium text-slate-500">{t.kpi.publishedDpp}</p>
                <p className="mt-2 text-2xl font-bold text-indigo-700">
                  {data.kpis.publishedDppCount}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  AuditLog: {data.kpis.auditLogCount} SHA-256 halka
                </p>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  KGK TSRS 2 / IFRS S2 — Scope 1, 2, 3 Emisyon Kırılımı (tCO2e)
                </h3>
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={scopeChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="tCO2e" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  TSRS 2 İklim Metrikleri & Ürün Özeti
                </h3>
                <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-slate-500">Toplam GHG (Scope 1+2+3)</p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {data.tsrs2.totalGhgTco2e.toLocaleString("tr-TR")} tCO2e
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-slate-500">Yenilenebilir Elektrik (YEK-G)</p>
                    <p className="mt-1 text-lg font-bold text-emerald-700">
                      %{data.tsrs2.renewableElectricitySharePct}
                    </p>
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  {data.products.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-900">
                          {locale === "tr" ? p.nameTr : p.nameEn}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500">
                          CN {p.cnCode} • İhracat: {p.annualEuExportT} t
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-indigo-700">
                          {p.see.totalSeeTco2PerT.toFixed(3)} tCO2e/t
                        </p>
                        <p className="text-[11px] text-emerald-700">
                          Tasarruf: {fmtEur(p.cost.savingsVsDefaultEur)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ==================== 2. e-FATURA XML & ONAY KUYRUĞU ==================== */}
        {tab === "invoices" && (
          <div className="space-y-6">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{t.invoices.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{t.invoices.subtitle}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href="/api/samples/elektrik_faturasi_ubl.xml"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.invoices.loadSampleElec}
                  </a>
                  <a
                    href="/api/samples/celik_hammadde_ubl.xml"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.invoices.loadSampleSteel}
                  </a>
                </div>
              </div>

              {!isModB ? (
                <label
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files[0];
                    if (file) void handleXmlUpload(file);
                  }}
                  className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-indigo-300 bg-indigo-50/40 p-8 text-center transition hover:bg-indigo-50"
                >
                  <FileUp className="h-8 w-8 text-indigo-600" />
                  <p className="mt-2 text-sm font-medium text-slate-800">{t.invoices.dropzone}</p>
                  <p className="mt-1 text-xs text-slate-500">GİB UBL-TR 1.2 (.xml)</p>
                  <input
                    type="file"
                    accept=".xml"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleXmlUpload(file);
                    }}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900">
                  <Lock className="h-4 w-4 shrink-0" />
                  Mod B (Güvence Denetimi) aktif: Yeni fatura yükleme ve satır onaylama kapalıdır; yalnızca kaynak fatura kanıtlarını inceleyebilirsiniz.
                </div>
              )}
            </Card>

            {/* Kaynak Faturalar & Fatura Detayı (Salt-Okunur İnceleme) */}
            <Card className="p-5">
              <h3 className="text-sm font-bold text-slate-900">
                Kaynak e-Faturalar ({data.invoices.length}) — Detay & UBL-TR XML İnceleme
              </h3>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {data.invoices.map((inv) => {
                  const active = selectedInvoiceId === inv.id;
                  return (
                    <div
                      key={inv.id}
                      onClick={() => {
                        setSelectedInvoiceId(active ? null : inv.id);
                        setShowRawXml(false);
                      }}
                      className={`cursor-pointer rounded-xl border p-4 text-xs transition ${
                        active
                          ? "border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-slate-900">{inv.invoiceNo}</span>
                        <Badge variant="outline">
                          {new Date(inv.issueDate).toLocaleDateString("tr-TR")}
                        </Badge>
                      </div>
                      <p className="mt-1 font-semibold text-slate-800">{inv.supplierName}</p>
                      <p className="text-[11px] text-slate-500">
                        VKN: {inv.supplierVkn} • {inv.lines.length} kalem • Toplam:{" "}
                        <strong className="text-slate-900">
                          {inv.payableAmount.toLocaleString("tr-TR")} {inv.currency}
                        </strong>
                      </p>
                      <p className="mt-2 font-medium text-indigo-600">
                        {active ? "Detayı Gizle ▲" : "Fatura Detayı & XML Gör ▼"}
                      </p>
                    </div>
                  );
                })}
              </div>

              {selectedInvoiceId &&
                (() => {
                  const inv = data.invoices.find((i) => i.id === selectedInvoiceId);
                  if (!inv) return null;
                  return (
                    <div className="mt-4 space-y-4 rounded-xl border border-indigo-200 bg-slate-50 p-4 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-semibold uppercase text-indigo-700">
                            Fatura Başlık & Taraf Bilgileri
                          </p>
                          <h4 className="mt-0.5 text-sm font-bold text-slate-900">
                            {inv.invoiceNo} — {inv.supplierName}
                          </h4>
                          <p className="text-slate-600">
                            Satıcı VKN: <span className="font-mono">{inv.supplierVkn}</span> → Alıcı:{" "}
                            {inv.customerName} (VKN: <span className="font-mono">{inv.customerVkn}</span>)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-[11px] text-slate-500">
                            ETTN: {inv.uuid ?? "—"}
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-slate-900">
                            {inv.payableAmount.toLocaleString("tr-TR")} {inv.currency}
                          </p>
                        </div>
                      </div>

                      {inv.document && (
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-slate-600">
                              Dosya: <strong>{inv.document.fileName}</strong> • SHA-256:{" "}
                              {inv.document.sha256.slice(0, 24)}...
                            </span>
                            {inv.document.content && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setShowRawXml((v) => !v);
                                }}
                              >
                                {showRawXml ? "Ham XML Gizle" : "Ham UBL-TR XML Göster"}
                              </Button>
                            )}
                          </div>
                          {showRawXml && inv.document.content && (
                            <pre className="mt-3 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-emerald-300">
                              {inv.document.content}
                            </pre>
                          )}
                        </div>
                      )}

                      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                            <tr>
                              <th className="p-2">#</th>
                              <th className="p-2">Mal / Hizmet</th>
                              <th className="p-2">GTİP / CN</th>
                              <th className="p-2">Fatura Miktarı</th>
                              <th className="p-2">Tutar</th>
                              <th className="p-2">Normalize</th>
                              <th className="p-2">Durum</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {inv.lines.map((l) => (
                              <tr key={l.id}>
                                <td className="p-2 font-mono">{l.lineNo}</td>
                                <td className="p-2 font-medium text-slate-900">{l.description}</td>
                                <td className="p-2 font-mono">{l.cnCode ?? "—"}</td>
                                <td className="p-2 font-mono">
                                  {l.quantity} {l.unitCode}
                                </td>
                                <td className="p-2 font-mono">
                                  {l.amount.toLocaleString("tr-TR")} {l.currency}
                                </td>
                                <td className="p-2 font-mono text-indigo-700">
                                  {l.normalizedQuantity} {l.normalizedUnit}
                                </td>
                                <td className="p-2">
                                  <Badge
                                    variant={
                                      l.reviewStatus === "PENDING_REVIEW" ? "warning" : "success"
                                    }
                                  >
                                    {l.reviewStatus}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
            </Card>

            {/* İnsan Onayı Kuyruğu */}
            <Card className="p-5">
              <h3 className="text-sm font-bold text-slate-900">{t.invoices.queueTitle}</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Fatura No</th>
                      <th className="py-2 pr-3">Açıklama</th>
                      <th className="py-2 pr-3">Kategori</th>
                      <th className="py-2 pr-3">Normalize</th>
                      <th className="py-2 pr-3">Güven</th>
                      <th className="py-2 pr-3">Durum</th>
                      <th className="py-2">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.invoices.flatMap((inv) =>
                      inv.lines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2.5 pr-3 font-mono font-medium">{inv.invoiceNo}</td>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium text-slate-900">{line.description}</p>
                            <p className="text-[11px] text-slate-500">{line.classifierReason}</p>
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge variant="outline">{line.category}</Badge>
                          </td>
                          <td className="py-2.5 pr-3 font-mono">
                            {line.normalizedQuantity} {line.normalizedUnit}
                          </td>
                          <td className="py-2.5 pr-3">{Math.round(line.confidence * 100)}%</td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              variant={
                                line.reviewStatus === "PENDING_REVIEW"
                                  ? "warning"
                                  : line.reviewStatus === "REJECTED"
                                    ? "danger"
                                    : "success"
                              }
                            >
                              {line.reviewStatus}
                            </Badge>
                          </td>
                          <td className="py-2.5">
                            {line.reviewStatus === "PENDING_REVIEW" && !isModB ? (
                              <div className="flex gap-1.5">
                                <Button
                                  size="sm"
                                  onClick={() => void handleReviewLine(line.id, "APPROVED")}
                                >
                                  {t.invoices.approve}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void handleReviewLine(line.id, "REJECTED")}
                                >
                                  {t.invoices.reject}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      )),
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        )}

        {/* ==================== 3. CBAM + TR-ETS SİMÜLATÖR ==================== */}
        {tab === "cbam" && (
          <div className="space-y-6">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{t.cbam.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{t.cbam.subtitle}</p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`/api/cbam/export?format=xml&euEts=${euEts}&trEts=${trEts}&trFree=${trFree / 100}&year=${simYear}`}
                    className={`inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 ${
                      isModB ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.cbam.exportXml}
                  </a>
                  <a
                    href={`/api/cbam/export?format=json&euEts=${euEts}&trEts=${trEts}&trFree=${trFree / 100}&year=${simYear}`}
                    className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 ${
                      isModB ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {t.cbam.exportJson}
                  </a>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t.cbam.euEts}</label>
                  <input
                    type="number"
                    value={euEts}
                    onChange={(e) => setEuEts(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t.cbam.trEts}</label>
                  <input
                    type="number"
                    value={trEts}
                    onChange={(e) => setTrEts(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t.cbam.trFree}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={trFree}
                    onChange={(e) => setTrFree(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">{t.cbam.year}</label>
                  <select
                    value={simYear}
                    onChange={(e) => setSimYear(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {[2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <Button onClick={() => void runSimulation(!isModB)} disabled={busy}>
                  <RefreshCw className="h-3.5 w-3.5" />
                  {isModB ? "Simüle Et (Salt-Okunur)" : t.cbam.recalculate}
                </Button>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-bold text-slate-900">{t.cbam.actualVsDefault}</h3>
              <div className="mt-4 h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={simChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey={locale === "tr" ? "Net Gerçek CBAM (€)" : "Actual Net CBAM (€)"}
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey={locale === "tr" ? "AB Varsayılan Ceza (€)" : "EU Default Penalty (€)"}
                      fill="#f43f5e"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        )}

        {/* ==================== 3B. VERGİ & GÜMRÜK MODÜLLERİ ==================== */}
        {tab === "taxes" && (
          <TaxSuitePanel
            initial={data.taxSuite}
            isModB={isModB}
            locale={locale}
            onAuditUpdated={loadAll}
          />
        )}

        {/* ==================== 4. DİJİTAL ÜRÜN PASAPORTU (DPP) ==================== */}
        {tab === "dpp" && (
          <div className="space-y-6">
            {!isModB && (
              <Card className="p-5">
                <h2 className="text-base font-bold text-slate-900">{t.dpp.publishNew}</h2>
                <form onSubmit={publishDpp} className="mt-3 flex flex-wrap items-end gap-3">
                  <div className="min-w-[220px] flex-1">
                    <label className="block text-xs font-medium text-slate-700">Ürün</label>
                    <select
                      value={dppProductId}
                      onChange={(e) => setDppProductId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {data.products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {locale === "tr" ? p.nameTr : p.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Parti / Lot No</label>
                    <input
                      value={dppBatch}
                      onChange={(e) => setDppBatch(e.target.value)}
                      className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      required
                    />
                  </div>
                  <Button type="submit">{t.dpp.publishNew}</Button>
                </form>
              </Card>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {dpps.map((d) => (
                <Card key={d.id} className="flex flex-col justify-between p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <Badge variant={d.carbonVerified ? "success" : "warning"}>
                        {d.carbonVerified ? "GDS 3000 Verified" : "Declared"}
                      </Badge>
                      <h3 className="text-sm font-bold text-slate-900">
                        {locale === "tr" ? d.product.nameTr : d.product.nameEn}
                      </h3>
                      <p className="font-mono text-xs text-slate-500">
                        GTIN: {d.gtin} • Lot: {d.batchNo}
                      </p>
                      <p className="text-xs text-slate-700">
                        Gömülü Emisyon:{" "}
                        <strong className="text-indigo-700">
                          {d.embeddedTco2PerT?.toFixed(3)} tCO2e/t
                        </strong>
                      </p>
                    </div>
                    <div
                      className="shrink-0 rounded-lg border border-slate-200 bg-white p-1"
                      dangerouslySetInnerHTML={{ __html: d.qrSvg }}
                    />
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                    <Link
                      href={d.digitalLinkPath}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t.dpp.openPublic}
                    </Link>
                    <a
                      href={`/api${d.digitalLinkPath}?format=jsonld`}
                      download={`dpp_${d.gtin}_${d.batchNo}.jsonld`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.dpp.downloadJsonLd}
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* ==================== 5. TEDARİKÇİ KOPİLOTU ==================== */}
        {tab === "suppliers" && (
          <div className="space-y-6">
            <Card className="p-5">
              <h2 className="text-base font-bold text-slate-900">{t.suppliers.title}</h2>
              <p className="mt-1 text-xs text-slate-500">{t.suppliers.subtitle}</p>

              {newSupplierLink && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  <span>
                    Yeni Zero-Login Link:{" "}
                    <strong className="font-mono">{newSupplierLink}</strong>
                  </span>
                  <Link href={newSupplierLink} className="font-semibold underline">
                    Portalda Aç →
                  </Link>
                </div>
              )}

              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {data.suppliers.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 p-4">
                    <p className="text-sm font-bold text-slate-900">{s.legalName}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {s.materialName} • CN {s.cnCode}
                    </p>
                    {!isModB && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3 w-full"
                        onClick={() => void createSupplierToken(s.id)}
                      >
                        {t.suppliers.createLink}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-bold text-slate-900">Tedarikçi Emisyon Beyanları</h3>
              <div className="mt-3 space-y-3">
                {supplierTokens.flatMap((tok) =>
                  tok.submissions.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{tok.supplier.legalName}</span>
                          {sub.tradeSecretShield && (
                            <Badge variant="warning">
                              <Lock className="h-3 w-3" />
                              {t.suppliers.shieldOn}
                            </Badge>
                          )}
                          <Badge
                            variant={
                              sub.status === "APPROVED"
                                ? "success"
                                : sub.status === "REJECTED"
                                  ? "danger"
                                  : "outline"
                            }
                          >
                            {sub.status}
                          </Badge>
                        </div>
                        <p className="text-slate-600">
                          CN: <span className="font-mono">{sub.cnCode}</span> • Beyan Edilen SEE:{" "}
                          <strong className="text-indigo-700">
                            {sub.declaredSeeTco2PerT} tCO2e/ton
                          </strong>
                        </p>
                        {sub.verificationNote && (
                          <p className="text-slate-500">{sub.verificationNote}</p>
                        )}
                      </div>
                      {sub.status === "PENDING" && !isModB && (
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => void reviewSupplierSubmission(sub.id, "APPROVED")}
                          >
                            Onayla & BOM Güncelle
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void reviewSupplierSubmission(sub.id, "REJECTED")}
                          >
                            Reddet
                          </Button>
                        </div>
                      )}
                    </div>
                  )),
                )}
              </div>
            </Card>
          </div>
        )}

        {/* ==================== 6. GÜVENCE DENETİMİ ODASI (MOD B) ==================== */}
        {tab === "assurance" && (
          <div className="space-y-6">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">{t.assurance.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{t.assurance.subtitle}</p>
                </div>
                <Button onClick={() => void verifyAuditChain()} disabled={busy}>
                  <ShieldCheck className="h-4 w-4" />
                  {t.assurance.verifyBtn}
                </Button>
              </div>

              {chainVerify && (
                <div
                  className={`mt-4 rounded-xl border p-4 text-xs ${
                    chainVerify.valid
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {chainVerify.valid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="h-4 w-4 text-rose-600" />
                    )}
                    {chainVerify.valid ? t.assurance.chainValid : t.assurance.chainBroken} (
                    {chainVerify.checked} halka kontrol edildi)
                  </div>
                  <p className="mt-1 break-all font-mono text-[11px]">
                    Head Hash: {chainVerify.headHash}
                  </p>
                </div>
              )}
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              {/* Bulgular / CAPA */}
              <Card className="p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Denetim Bulguları & CAPA Kayıtları
                </h3>
                <div className="mt-3 space-y-3">
                  {data.findings.map((f) => (
                    <div key={f.id} className="rounded-lg border border-slate-200 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <Badge variant={f.status === "OPEN" ? "warning" : "success"}>
                          {f.severity} • {f.status}
                        </Badge>
                        <span className="text-[11px] text-slate-400">{f.author.fullName}</span>
                      </div>
                      <p className="mt-1.5 font-semibold text-slate-900">{f.title}</p>
                      <p className="mt-1 text-slate-600">{f.description}</p>
                    </div>
                  ))}
                </div>

                {isModB && data.engagements[0] && (
                  <form onSubmit={createFinding} className="mt-5 space-y-3 border-t pt-4">
                    <p className="text-xs font-bold text-slate-900">{t.assurance.newFinding}</p>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={findingSeverity}
                        onChange={(e) =>
                          setFindingSeverity(e.target.value as "OBSERVATION" | "MINOR" | "MAJOR")
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                      >
                        <option value="OBSERVATION">OBSERVATION</option>
                        <option value="MINOR">MINOR</option>
                        <option value="MAJOR">MAJOR</option>
                      </select>
                      <input
                        placeholder="Bulgu başlığı"
                        value={findingTitle}
                        onChange={(e) => setFindingTitle(e.target.value)}
                        className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        required
                      />
                    </div>
                    <textarea
                      placeholder="Denetim kanıtı ve CAPA açıklaması..."
                      value={findingDesc}
                      onChange={(e) => setFindingDesc(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      rows={2}
                      required
                    />
                    <Button type="submit" size="sm">
                      Bulguyu Kaydet
                    </Button>
                  </form>
                )}
              </Card>

              {/* Değiştirilemez AuditLog Zinciri */}
              <Card className="p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Değiştirilemez SHA-256 AuditLog Akışı
                </h3>
                <div className="mt-3 max-h-96 space-y-2 overflow-y-auto pr-1">
                  {data.recentAudits.map((a) => (
                    <div key={a.id} className="rounded-lg bg-slate-50 p-2.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-indigo-700">
                          #{a.seq} {a.action}
                        </span>
                        <Badge variant="outline">{a.actorMode}</Badge>
                      </div>
                      <p className="mt-1 truncate font-mono text-[10px] text-slate-500">
                        SHA-256: {a.hash}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
