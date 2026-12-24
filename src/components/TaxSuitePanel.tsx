"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  Briefcase,
  Building,
  CalendarClock,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  Globe2,
  Landmark,
  PackageCheck,
  ShieldAlert,
  Trees,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge, Button, Card } from "@/components/ui/primitives";
import {
  CORPORATE_TAX_CALENDAR,
  computeLateTaxPenalty,
} from "@/lib/domain/taxes/compliance-calendar";

export interface TaxSuiteData {
  gekapPlastic: {
    totalGekapTry: number;
    totalGekapEur: number;
    totalEuPlasticTaxEur: number;
    totalRecycledSavingsEur: number;
    totalCombinedEur: number;
  };
  eudr: {
    status: "COMPLIANT" | "ACTION_REQUIRED" | "HIGH_PENALTY_RISK";
    complianceScorePct: number;
    maxStatutoryPenaltyEur: number;
    estimatedExposureEur: number;
    protectedValueEur: number;
    missingControls: string[];
  };
  tradeExcise: {
    refundableVatTry: number;
    refundableVatEur: number;
    exciseExemptionTry: number;
    exciseExemptionEur: number;
    customsDutySavedEur: number;
    totalTaxBenefitEur: number;
  };
  corporatePillar2: {
    taxableBaseTry: number;
    effectiveStatutoryRatePct: number;
    standardCorporateTaxTry: number;
    domesticMinimumTaxTry: number;
    finalDomesticTaxTry: number;
    effectiveTaxRatePct: number;
    pillar2TopUpTry: number;
    pillar2TopUpEur: number;
    exportRateDiscountSavedTry: number;
  };
  incentivesRd: {
    rdBaseDeductionTry: number;
    rdIncrementalBonusTry: number;
    rdCorporateTaxSavedTry: number;
    payrollWithholdingSavedTry: number;
    sgkEmployerSupportTry: number;
    investmentTaxCreditCapTry: number;
    totalIncentiveBenefitTry: number;
    totalIncentiveBenefitEur: number;
  };
  stampKkdfDhv: {
    stampTaxPayableTry: number;
    stampTaxExportExemptionSavedTry: number;
    kkdfCostTry: number;
    bsmvCostTry: number;
    digitalServiceTaxTry: number;
    totalTransactionTaxTry: number;
    totalTransactionTaxEur: number;
  };
  withholdingTp: {
    appliedWithholdingRatePct: number;
    grossedUpPaymentEur: number;
    withholdingTaxEur: number;
    treatySavingsEur: number;
    tpDisguisedProfitEur: number;
    tpTaxAndPenaltyRiskEur: number;
  };
  payrollSgk: {
    annualGrossPayrollTry: number;
    annualEmployeeSgkTry: number;
    annualIncomeTaxTry: number;
    annualStampTaxTry: number;
    annualNetPaidToStaffTry: number;
    grossEmployerSgkTry: number;
    fivePointDiscountSavedTry: number;
    totalAnnualEmployerCostTry: number;
    totalAnnualEmployerCostEur: number;
  };
  facilityPropertyMtv: {
    buildingPropertyTaxTry: number;
    landPropertyTaxTry: number;
    osbExemptionSavedTry: number;
    sanitationTaxTry: number;
    fleetMtvTry: number;
    passengerVehicleKkegTry: number;
    kkegCorporateTaxImpactTry: number;
    totalAnnualFacilityAndFleetTaxTry: number;
    totalAnnualFacilityAndFleetTaxEur: number;
  };
  inflationDepreciation: {
    assetInflationAdjustmentTry: number;
    equityInflationAdjustmentTry: number;
    netInflationProfitOrLossTry: number;
    inflationTaxImpactTry: number;
    normalAnnualDepreciationTry: number;
    acceleratedFirstYearDepreciationTry: number;
    acceleratedTaxShieldGainTry: number;
    acceleratedTaxShieldGainEur: number;
  };
}

type TaxModuleKey =
  | "summary"
  | "payroll"
  | "corporate"
  | "trade"
  | "rd"
  | "gekap"
  | "facility"
  | "stamp"
  | "withholding"
  | "eudr"
  | "inflation"
  | "calendar";

export function TaxSuitePanel({
  initial,
  isModB,
  locale = "tr",
  onAuditUpdated,
}: {
  initial: TaxSuiteData;
  isModB: boolean;
  locale?: "tr" | "en";
  onAuditUpdated: () => Promise<void>;
}) {
  const [data, setData] = useState<TaxSuiteData>(initial);
  useEffect(() => {
    setData(initial);
  }, [initial]);
  const [activeMod, setActiveMod] = useState<TaxModuleKey>("summary");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 1. GEKAP & AB Plastik
  const [plasticDomesticKg, setPlasticDomesticKg] = useState(15000);
  const [plasticEuKg, setPlasticEuKg] = useState(25000);
  const [recycledPct, setRecycledPct] = useState(35);
  const [woodDomesticKg, setWoodDomesticKg] = useState(32000);

  // 2. KDV İadesi / ÖTV / Gümrük
  const [exportEur, setExportEur] = useState(8325000);
  const [incurredVatTry, setIncurredVatTry] = useState(44000000);
  const [exciseTry, setExciseTry] = useState(1850000);
  const [hasAtr, setHasAtr] = useState(true);
  const [mfnPct, setMfnPct] = useState(6.5);

  // 3. EUDR
  const [eudrExportEur, setEudrExportEur] = useState(8325000);
  const [hasGeo, setHasGeo] = useState(true);
  const [hasCutoff, setHasCutoff] = useState(false);
  const [hasDds, setHasDds] = useState(true);

  // 4. Kurumlar Vergisi & Pillar Two
  const [profitTry, setProfitTry] = useState(120000000);
  const [exportSharePct, setExportSharePct] = useState(65);
  const [exemptionsTry, setExemptionsTry] = useState(28000000);
  const [pillar2InScope, setPillar2InScope] = useState(true);

  // 5. Ar-Ge (5746) & Teşvik
  const [rdSpendTry, setRdSpendTry] = useState(14000000);
  const [prevRdSpendTry, setPrevRdSpendTry] = useState(9500000);
  const [rdPayrollTry, setRdPayrollTry] = useState(11000000);
  const [capexTry, setCapexTry] = useState(25000000);

  // 6. Damga, KKDF, BSMV, DHV
  const [domContractTry, setDomContractTry] = useState(12000000);
  const [expContractTry, setExpContractTry] = useState(316000000);
  const [kkdfImportTry, setKkdfImportTry] = useState(6500000);
  const [bankFinTry, setBankFinTry] = useState(3200000);
  const [dhvRevTry, setDhvRevTry] = useState(0);

  // 7. Stopaj (ÇVÖA) & Transfer Fiyatlandırması
  const [netForeignPayEur, setNetForeignPayEur] = useState(140000);
  const [hasResCert, setHasResCert] = useState(true);
  const [relatedSalesEur, setRelatedSalesEur] = useState(2500000);
  const [tpDevPct, setTpDevPct] = useState(4);

  // 8. Fabrika Bordro & SGK
  const [empCount, setEmpCount] = useState(240);
  const [avgGrossTry, setAvgGrossTry] = useState(48000);
  const [has5PtSgk, setHas5PtSgk] = useState(true);

  // 9. Fabrika Emlak, OSB, ÇTV & Filo MTV
  const [bldgValTry, setBldgValTry] = useState(95000000);
  const [landValTry, setLandValTry] = useState(32000000);
  const [isInOsb, setIsInOsb] = useState(true);
  const [sanitationTry, setSanitationTry] = useState(42000);
  const [carCount, setCarCount] = useState(12);
  const [truckCount, setTruckCount] = useState(8);
  const [carExpenseTry, setCarExpenseTry] = useState(2600000);

  // 10. Enflasyon Düzeltmesi & Amortisman
  const [nonMonAssetsTry, setNonMonAssetsTry] = useState(210000000);
  const [equityTry, setEquityTry] = useState(145000000);
  const [yiUfePct, setYiUfePct] = useState(34);
  const [machineryTry, setMachineryTry] = useState(42000000);

  // 11. Gecikme Zammı & VUK 371 Pişmanlık
  const [lateTaxPrincipalTry, setLateTaxPrincipalTry] = useState(1500000);
  const [daysLate, setDaysLate] = useState(30);
  const [useVuk371, setUseVuk371] = useState(true);

  const runTax = async (
    kind:
      | "GEKAP_PLASTIC"
      | "TRADE_EXCISE_VAT"
      | "EUDR_RISK"
      | "CORPORATE_PILLAR2"
      | "INCENTIVES_RD"
      | "STAMP_KKDF_DHV"
      | "WITHHOLDING_TP"
      | "PAYROLL_SGK"
      | "FACILITY_PROPERTY_MTV"
      | "INFLATION_DEPRECIATION",
  ) => {
    setBusy(true);
    setMsg(null);
    try {
      let payload: Record<string, unknown>;
      switch (kind) {
        case "GEKAP_PLASTIC":
          payload = {
            kind,
            eurTryRate: 38,
            items: [
              {
                material: "PLASTIC_PACKAGING",
                domesticKg: plasticDomesticKg,
                exportedToEuKg: plasticEuKg,
                recycledContentShare: recycledPct / 100,
              },
              { material: "WOOD_PALLET", domesticKg: woodDomesticKg, exportedToEuKg: 0 },
            ],
          };
          break;
        case "TRADE_EXCISE_VAT":
          payload = {
            kind,
            exportValueEur: exportEur,
            eurTryRate: 38,
            incurredVatTry,
            vatRate: 0.2,
            exciseTaxPaidTry: exciseTry,
            hasOriginCertificate: hasAtr,
            mfnCustomsDutyRate: mfnPct / 100,
          };
          break;
        case "EUDR_RISK":
          payload = {
            kind,
            commodity: "RUBBER",
            cnCode: "40169300",
            euExportValueEur: eudrExportEur,
            annualEuTurnoverEur: Math.round(eudrExportEur * 1.6),
            hasGeolocationPolygon: hasGeo,
            deforestationFreeVerified: hasCutoff,
            hasDdsReference: hasDds,
          };
          break;
        case "CORPORATE_PILLAR2":
          payload = {
            kind,
            commercialProfitTry: profitTry,
            exportRevenueShare: exportSharePct / 100,
            manufacturingShare: Math.max(0, 1 - exportSharePct / 100),
            exemptionsAndDeductionsTry: exemptionsTry,
            isPillar2InScope: pillar2InScope,
            eurTryRate: 38,
          };
          break;
        case "INCENTIVES_RD":
          payload = {
            kind,
            rdSpendTry,
            prevYearRdSpendTry: prevRdSpendTry,
            rdPayrollTry,
            payrollWithholdingSupportRate: 0.9,
            incentiveCapexTry: capexTry,
            investmentContributionRate: 0.3,
            corporateTaxRate: 0.25,
            eurTryRate: 38,
          };
          break;
        case "STAMP_KKDF_DHV":
          payload = {
            kind,
            domesticContractValueTry: domContractTry,
            exportContractValueTry: expContractTry,
            deferredImportTry: kkdfImportTry,
            bankFinanceCostTry: bankFinTry,
            digitalServiceRevenueTry: dhvRevTry,
            eurTryRate: 38,
          };
          break;
        case "WITHHOLDING_TP":
          payload = {
            kind,
            crossBorderNetPaymentEur: netForeignPayEur,
            localWithholdingRate: 0.2,
            treatyWithholdingRate: 0.1,
            hasResidenceCertificate: hasResCert,
            relatedPartySalesEur: relatedSalesEur,
            armLengthDeviationRate: tpDevPct / 100,
            eurTryRate: 38,
          };
          break;
        case "PAYROLL_SGK":
          payload = {
            kind,
            employeeCount: empCount,
            avgMonthlyGrossTry: avgGrossTry,
            has5PointSgkDiscount: has5PtSgk,
            eurTryRate: 38,
          };
          break;
        case "FACILITY_PROPERTY_MTV":
          payload = {
            kind,
            buildingTaxValueTry: bldgValTry,
            landTaxValueTry: landValTry,
            isMetropolitan: true,
            isInOsb,
            annualSanitationTaxTry: sanitationTry,
            passengerCarCount: carCount,
            commercialFleetCount: truckCount,
            passengerVehicleExpenseTry: carExpenseTry,
            eurTryRate: 38,
          };
          break;
        case "INFLATION_DEPRECIATION":
          payload = {
            kind,
            nonMonetaryAssetsTry: nonMonAssetsTry,
            equityTry,
            yiUfeRate: yiUfePct / 100,
            depreciableMachineryTry: machineryTry,
            usefulLifeYears: 5,
            corporateTaxRate: 0.25,
            eurTryRate: 38,
          };
          break;
      }

      const res = await fetch("/api/taxes/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error);

      setData((prev) => ({
        ...prev,
        gekapPlastic: kind === "GEKAP_PLASTIC" ? j.result : prev.gekapPlastic,
        tradeExcise: kind === "TRADE_EXCISE_VAT" ? j.result : prev.tradeExcise,
        eudr: kind === "EUDR_RISK" ? j.result : prev.eudr,
        corporatePillar2: kind === "CORPORATE_PILLAR2" ? j.result : prev.corporatePillar2,
        incentivesRd: kind === "INCENTIVES_RD" ? j.result : prev.incentivesRd,
        stampKkdfDhv: kind === "STAMP_KKDF_DHV" ? j.result : prev.stampKkdfDhv,
        withholdingTp: kind === "WITHHOLDING_TP" ? j.result : prev.withholdingTp,
        payrollSgk: kind === "PAYROLL_SGK" ? j.result : prev.payrollSgk,
        facilityPropertyMtv: kind === "FACILITY_PROPERTY_MTV" ? j.result : prev.facilityPropertyMtv,
        inflationDepreciation: kind === "INFLATION_DEPRECIATION" ? j.result : prev.inflationDepreciation,
      }));
      setMsg(`${kind} deterministik hesaplandı ve SHA-256 AuditLog zincirine kaydedildi.`);
      await onAuditUpdated();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const fmtEur = (n: number) =>
    new Intl.NumberFormat("tr-TR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
  const fmtTry = (n: number) =>
    new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(n);

  const totalCombinedSavingsEur =
    data.tradeExcise.totalTaxBenefitEur +
    data.gekapPlastic.totalRecycledSavingsEur +
    data.incentivesRd.totalIncentiveBenefitEur +
    data.corporatePillar2.exportRateDiscountSavedTry / 38 +
    data.stampKkdfDhv.stampTaxExportExemptionSavedTry / 38 +
    data.withholdingTp.treatySavingsEur +
    data.payrollSgk.fivePointDiscountSavedTry / 38 +
    data.facilityPropertyMtv.osbExemptionSavedTry / 38;

  const chartData = [
    { name: "KDV+ÖTV+A.TR (€)", tutar: Math.round(data.tradeExcise.totalTaxBenefitEur) },
    { name: "Ar-Ge & Teşvik (€)", tutar: Math.round(data.incentivesRd.totalIncentiveBenefitEur) },
    { name: "İhracat KVK İnd. (€)", tutar: Math.round(data.corporatePillar2.exportRateDiscountSavedTry / 38) },
    { name: "5 Puan SGK İnd. (€)", tutar: Math.round(data.payrollSgk.fivePointDiscountSavedTry / 38) },
    {
      name: "Damga+OSB İst. (€)",
      tutar: Math.round((data.stampKkdfDhv.stampTaxExportExemptionSavedTry + data.facilityPropertyMtv.osbExemptionSavedTry) / 38),
    },
  ];

  const isEn = locale === "en";
  const menuItems: Array<{ key: TaxModuleKey; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: "summary", label: isEn ? "Tax Cockpit Overview" : "Genel Vergi Kokpiti", sub: isEn ? "11 Modules Consolidated" : "11 Modül Konsolide Özet", icon: BarChart3 },
    { key: "payroll", label: isEn ? "Payroll, Income Tax & SGK" : "Bordro, Gelir Vergisi & SGK", sub: isEn ? "Brackets (15-40%) + 5pt" : "Dilimler (%15-%40) + 5 Puan", icon: Users },
    { key: "corporate", label: isEn ? "Corporate Tax & Pillar Two" : "Kurumlar Vergisi & Pillar Two", sub: "20%/24%/25% + 10% + 15%", icon: Briefcase },
    { key: "inflation", label: isEn ? "Inflation Adj. & Depreciation" : "Enflasyon Düz. & Amortisman", sub: "VUK Mük. 298 + Declining", icon: TrendingUp },
    { key: "trade", label: isEn ? "Export VAT, Excise & Customs" : "KDV İadesi, ÖTV & A.TR Gümrük", sub: "VAT Refund + A.TR/EUR.1", icon: Landmark },
    { key: "rd", label: isEn ? "R&D (5746) & Capex Incentives" : "Ar-Ge (5746) & Yatırım Teşvik", sub: "Technopark + YKO Credit", icon: Cpu },
    { key: "gekap", label: isEn ? "TR GEKAP & EU Plastic Tax" : "TR GEKAP & AB Plastik Vergisi", sub: "Annex-1 + 0.80 EUR/kg", icon: PackageCheck },
    { key: "facility", label: isEn ? "Property (OIZ), ÇTV & Fleet MTV" : "Emlak (OSB), ÇTV & Filo MTV", sub: isEn ? "Facility + 30% KKEG" : "Tesis + %30 KKEG", icon: Building },
    { key: "stamp", label: isEn ? "Stamp, KKDF, BSMV & DST" : "Damga, KKDF, BSMV & DHV", sub: "Stamp + 6% KKDF + 7.5% DST", icon: FileSpreadsheet },
    { key: "withholding", label: isEn ? "Withholding (DTA) & TP" : "Stopaj (ÇVÖA) & Transfer Fiy.", sub: isEn ? "Treaty + Arm's Length" : "Mukimlik + Örtülü Kazanç", icon: Globe2 },
    { key: "eudr", label: isEn ? "EU EUDR Deforestation Risk" : "AB EUDR Ormansızlaşma Riski", sub: "EU 2023/1115 + 4% Cap", icon: Trees },
    { key: "calendar", label: isEn ? "Filing Calendar & Late Penalty" : "Beyan Takvimi & Gecikme Zammı", sub: "GİB/EU Deadlines + VUK 371", icon: CalendarClock },
  ];

  const lateResult = computeLateTaxPenalty({
    principalTaxTry: lateTaxPrincipalTry,
    daysLate,
    monthlyInterestRate: 0.045,
    useVoluntaryDisclosureVuk371: useVuk371,
  });

  return (
    <div className="space-y-4">
      {msg && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs font-medium text-indigo-900">
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* SOL MENÜ — Her vergi modülü ayrı seçilebilir */}
        <aside className="space-y-1.5 lg:col-span-3">
          <Card className="p-2">
            <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Vergi & Uyum Modülleri
            </p>
            <div className="space-y-1">
              {menuItems.map((m) => {
                const Icon = m.icon;
                const active = activeMod === m.key;
                return (
                  <button
                    key={m.key}
                    onClick={() => setActiveMod(m.key)}
                    className={`flex w-full cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                      active
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-white" : "text-slate-500"}`} />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold">{m.label}</p>
                      <p className={`truncate text-[10px] ${active ? "text-indigo-100" : "text-slate-500"}`}>
                        {m.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>
        </aside>

        {/* SAĞ EKRAN — Seçilen modülün tam ekran çalışma alanı */}
        <div className="space-y-6 lg:col-span-9">
          {/* 0. GENEL KOKPİT */}
          {activeMod === "summary" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-emerald-200 bg-gradient-to-br from-emerald-600 to-teal-700 p-4 text-white">
                  <p className="text-xs font-medium text-emerald-100">Toplam Vergi İadesi & Tasarruf</p>
                  <p className="mt-1.5 text-2xl font-bold">{fmtEur(totalCombinedSavingsEur)}</p>
                  <p className="mt-1 text-[11px] text-emerald-100">9 Modül Konsolide</p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium text-slate-500">Kurumlar Vergisi & Pillar Two</p>
                  <p className="mt-1.5 text-xl font-bold text-slate-900">
                    {fmtTry(data.corporatePillar2.finalDomesticTaxTry)}
                  </p>
                  <p className="text-[11px] text-slate-500">ETR: %{data.corporatePillar2.effectiveTaxRatePct}</p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium text-slate-500">Yıllık Fabrika Bordro + SGK</p>
                  <p className="mt-1.5 text-xl font-bold text-indigo-700">
                    {fmtTry(data.payrollSgk.totalAnnualEmployerCostTry)}
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    5 Puan Tasarruf: {fmtTry(data.payrollSgk.fivePointDiscountSavedTry)}
                  </p>
                </Card>
                <Card className="p-4">
                  <p className="text-xs font-medium text-slate-500">EUDR & TP Riski</p>
                  <p className="mt-1.5 text-xl font-bold text-rose-700">
                    {fmtEur(data.eudr.estimatedExposureEur + data.withholdingTp.tpTaxAndPenaltyRiskEur)}
                  </p>
                  <p className="text-[11px] text-slate-500">EUDR: {data.eudr.status}</p>
                </Card>
              </div>

              <Card className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isEn
                      ? "11 Tax & Compliance Modules — Consolidated Refunds, Exemptions & Incentives (EUR)"
                      : "11 Vergi & Uyum Modülü — Konsolide İade, İstisna ve Teşvik Kazancı (EUR)"}
                  </h3>
                  <div className="flex gap-2">
                    <a
                      href="/api/taxes/export?format=csv"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {isEn ? "Export Excel (CSV)" : "Excel (CSV) Rapor İndir"}
                    </a>
                    <a
                      href="/api/taxes/export?format=json"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      JSON
                    </a>
                  </div>
                </div>
                <div className="mt-4 h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="tutar" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </>
          )}

          {/* 1. BORDRO, GELİR VERGİSİ DİLİMLERİ & SGK */}
          {activeMod === "payroll" && (
            <Card className="space-y-5 p-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Fabrika Bordro, Artan Oranlı Gelir Vergisi Dilimleri & SGK İşveren Maliyeti
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Gelir Vergisi dilimleri (%15 → %20 → %27 → %35 → %40), çalışan/işveren SGK + İşsizlik ve 5510 Md. 81/ı 5 Puan Hazine İndirimi.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-3 text-xs">
                <label className="block">
                  Fabrika Çalışan Sayısı
                  <input type="number" value={empCount} onChange={(e) => setEmpCount(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <label className="block">
                  Ort. Aylık Brüt Maaş (TRY)
                  <input type="number" value={avgGrossTry} onChange={(e) => setAvgGrossTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <label className="flex items-center gap-2 pt-6 font-medium">
                  <input type="checkbox" checked={has5PtSgk} onChange={(e) => setHas5PtSgk(e.target.checked)} />
                  5510 5 Puan SGK İndirimi Aktif
                </label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("PAYROLL_SGK")}>
                Bordro & Gelir Vergisi Dilimlerini Hesapla
              </Button>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Yıllık Brüt Bordro</p><p className="mt-1 text-base font-bold">{fmtTry(data.payrollSgk.annualGrossPayrollTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Yıllık Gelir Vergisi</p><p className="mt-1 text-base font-bold text-indigo-700">{fmtTry(data.payrollSgk.annualIncomeTaxTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Damga Vergisi (%0.759)</p><p className="mt-1 text-base font-bold">{fmtTry(data.payrollSgk.annualStampTaxTry)}</p></div>
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">5 Puan SGK Teşvik Tasarrufu</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtTry(data.payrollSgk.fivePointDiscountSavedTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Personele Net Ödenen</p><p className="mt-1 text-base font-bold">{fmtTry(data.payrollSgk.annualNetPaidToStaffTry)}</p></div>
                <div className="rounded-lg bg-slate-900 p-3 text-white"><p className="text-slate-300">Toplam İşveren Maliyeti</p><p className="mt-1 text-base font-bold">{fmtTry(data.payrollSgk.totalAnnualEmployerCostTry)}</p></div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 text-xs">
                <p className="font-semibold text-slate-800">Uygulanan Yıllık Gelir Vergisi Dilimleri (GVK Md. 103 Gösterge)</p>
                <div className="mt-2 grid grid-cols-5 gap-2 text-center font-mono text-[11px]">
                  <div className="rounded bg-slate-100 p-1.5">0 – 158B ₺<br /><strong>%15</strong></div>
                  <div className="rounded bg-slate-100 p-1.5">158B – 330B ₺<br /><strong>%20</strong></div>
                  <div className="rounded bg-slate-100 p-1.5">330B – 1.2M ₺<br /><strong>%27</strong></div>
                  <div className="rounded bg-slate-100 p-1.5">1.2M – 4.3M ₺<br /><strong>%35</strong></div>
                  <div className="rounded bg-slate-100 p-1.5">4.3M+ ₺<br /><strong>%40</strong></div>
                </div>
              </div>
            </Card>
          )}

          {/* 2. KURUMLAR VERGİSİ & PILLAR TWO */}
          {activeMod === "corporate" && (
            <Card className="space-y-5 p-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Kurumlar Vergisi (%20 İhracat / %24 İmalat / %25 Genel), %10 Asgari & OECD Pillar Two (%15)
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">Ticari Bilanço Kârı (TRY)<input type="number" value={profitTry} onChange={(e) => setProfitTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">İhracat Hasılat Payı (%)<input type="number" min={0} max={100} value={exportSharePct} onChange={(e) => setExportSharePct(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">İstisna & İndirimler (TRY)<input type="number" value={exemptionsTry} onChange={(e) => setExemptionsTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 pt-6 font-medium"><input type="checkbox" checked={pillar2InScope} onChange={(e) => setPillar2InScope(e.target.checked)} />OECD Pillar Two (750M€+ Grup)</label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("CORPORATE_PILLAR2")}>Kurumlar & Pillar Two Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Vergi Matrahı</p><p className="mt-1 text-base font-bold">{fmtTry(data.corporatePillar2.taxableBaseTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">%10 Yerel Asgari Taban</p><p className="mt-1 text-base font-bold">{fmtTry(data.corporatePillar2.domesticMinimumTaxTry)}</p></div>
                <div className="rounded-lg bg-slate-900 p-3 text-white"><p className="text-slate-300">Ödenecek TR KVK (ETR %{data.corporatePillar2.effectiveTaxRatePct})</p><p className="mt-1 text-base font-bold">{fmtTry(data.corporatePillar2.finalDomesticTaxTry)}</p></div>
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">İhracat 5 Puan İndirim Tasarrufu</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtTry(data.corporatePillar2.exportRateDiscountSavedTry)}</p></div>
                <div className="rounded-lg bg-rose-50 p-3"><p className="text-rose-700">OECD Pillar Two Top-Up (%15)</p><p className="mt-1 text-base font-bold text-rose-900">{fmtTry(data.corporatePillar2.pillar2TopUpTry)} ({fmtEur(data.corporatePillar2.pillar2TopUpEur)})</p></div>
              </div>
            </Card>
          )}

          {/* 3. KDV İADESİ, ÖTV & A.TR GÜMRÜK */}
          {activeMod === "trade" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">İhracat KDV İadesi (3065 Md. 11/1-a), ÖTV İstisnası & A.TR / EUR.1 Gümrük</h2>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">İhracat Bedeli (EUR)<input type="number" value={exportEur} onChange={(e) => setExportEur(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Yüklenilen KDV (TRY)<input type="number" value={incurredVatTry} onChange={(e) => setIncurredVatTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">İhraç / Girdi ÖTV (TRY)<input type="number" value={exciseTry} onChange={(e) => setExciseTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">MFN Gümrük Vergisi (%)<input type="number" step="0.5" value={mfnPct} onChange={(e) => setMfnPct(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 sm:col-span-2 font-medium"><input type="checkbox" checked={hasAtr} onChange={(e) => setHasAtr(e.target.checked)} />A.TR / EUR.1 Menşe Belgesi Düzenlendi</label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("TRADE_EXCISE_VAT")}>KDV / ÖTV / Gümrük Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">İade Alınabilir KDV</p><p className="mt-1 text-base font-bold">{fmtTry(data.tradeExcise.refundableVatTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">ÖTV İstisnası</p><p className="mt-1 text-base font-bold">{fmtTry(data.tradeExcise.exciseExemptionTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">A.TR Gümrük Tasarrufu</p><p className="mt-1 text-base font-bold">{fmtEur(data.tradeExcise.customsDutySavedEur)}</p></div>
                <div className="rounded-lg bg-emerald-600 p-3 text-white"><p className="text-emerald-100">Toplam İade & Kazanç</p><p className="mt-1 text-base font-bold">{fmtEur(data.tradeExcise.totalTaxBenefitEur)}</p></div>
              </div>
            </Card>
          )}

          {/* 4. AR-GE & YATIRIM TEŞVİK */}
          {activeMod === "rd" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">Ar-Ge İndirimi (5746), Teknopark (4691) & Yatırım Teşvik (YKO)</h2>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">Dönem Ar-Ge Harcaması (TRY)<input type="number" value={rdSpendTry} onChange={(e) => setRdSpendTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Önceki Yıl Ar-Ge (TRY)<input type="number" value={prevRdSpendTry} onChange={(e) => setPrevRdSpendTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Ar-Ge Personel Maaşları (TRY)<input type="number" value={rdPayrollTry} onChange={(e) => setRdPayrollTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Yatırım Teşvik Harcaması (TRY)<input type="number" value={capexTry} onChange={(e) => setCapexTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("INCENTIVES_RD")}>Ar-Ge & Teşvik Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Ar-Ge KVK Tasarrufu</p><p className="mt-1 text-base font-bold">{fmtTry(data.incentivesRd.rdCorporateTaxSavedTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Stopaj + SGK Desteği</p><p className="mt-1 text-base font-bold">{fmtTry(data.incentivesRd.payrollWithholdingSavedTry + data.incentivesRd.sgkEmployerSupportTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Yatırım Katkı (YKO)</p><p className="mt-1 text-base font-bold">{fmtTry(data.incentivesRd.investmentTaxCreditCapTry)}</p></div>
                <div className="rounded-lg bg-emerald-600 p-3 text-white"><p className="text-emerald-100">Toplam Teşvik Kazancı</p><p className="mt-1 text-base font-bold">{fmtTry(data.incentivesRd.totalIncentiveBenefitTry)}</p></div>
              </div>
            </Card>
          )}

          {/* 5. GEKAP & AB PLASTİK */}
          {activeMod === "gekap" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">Türkiye GEKAP (Çevre Kanunu Ek-1) & AB Plastik Ambalaj Vergisi (0.80 €/kg)</h2>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">Yurt İçi Plastik Ambalaj (kg)<input type="number" value={plasticDomesticKg} onChange={(e) => setPlasticDomesticKg(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">AB İhraç Plastik Ambalaj (kg)<input type="number" value={plasticEuKg} onChange={(e) => setPlasticEuKg(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Geri Dönüştürülmüş İçerik (%)<input type="number" value={recycledPct} onChange={(e) => setRecycledPct(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Yurt İçi Ahşap Palet (kg)<input type="number" value={woodDomesticKg} onChange={(e) => setWoodDomesticKg(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("GEKAP_PLASTIC")}>GEKAP & AB Plastik Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">TR GEKAP (TRY)</p><p className="mt-1 text-base font-bold">{fmtTry(data.gekapPlastic.totalGekapTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">AB Plastik Vergisi</p><p className="mt-1 text-base font-bold">{fmtEur(data.gekapPlastic.totalEuPlasticTaxEur)}</p></div>
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">Geri Dönüşüm Tasarrufu</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtEur(data.gekapPlastic.totalRecycledSavingsEur)}</p></div>
                <div className="rounded-lg bg-slate-900 p-3 text-white"><p className="text-slate-300">Toplam Yük (EUR)</p><p className="mt-1 text-base font-bold">{fmtEur(data.gekapPlastic.totalCombinedEur)}</p></div>
              </div>
            </Card>
          )}

          {/* 6. FABRİKA EMLAK, ÇTV & FİLO MTV */}
          {activeMod === "facility" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">Fabrika Emlak (OSB Muafiyeti), Çevre Temizlik Vergisi (ÇTV), Filo MTV & %30 KKEG</h2>
              <div className="grid gap-4 sm:grid-cols-3 text-xs">
                <label className="block">Fabrika Bina Rayiç (TRY)<input type="number" value={bldgValTry} onChange={(e) => setBldgValTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Fabrika Arsa Rayiç (TRY)<input type="number" value={landValTry} onChange={(e) => setLandValTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Yıllık ÇTV (TRY)<input type="number" value={sanitationTry} onChange={(e) => setSanitationTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Binek Araç Adedi<input type="number" value={carCount} onChange={(e) => setCarCount(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Ticari / Tır / Forklift<input type="number" value={truckCount} onChange={(e) => setTruckCount(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Binek Araç Gideri (TRY)<input type="number" value={carExpenseTry} onChange={(e) => setCarExpenseTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 sm:col-span-3 font-medium"><input type="checkbox" checked={isInOsb} onChange={(e) => setIsInOsb(e.target.checked)} />Organize Sanayi Bölgesi (OSB) İçinde — Bina Emlak Muafiyeti</label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("FACILITY_PROPERTY_MTV")}>Tesis Emlak & Filo MTV Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">OSB Emlak Muafiyeti</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtTry(data.facilityPropertyMtv.osbExemptionSavedTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Filo Yıllık MTV</p><p className="mt-1 text-base font-bold">{fmtTry(data.facilityPropertyMtv.fleetMtvTry)}</p></div>
                <div className="rounded-lg bg-rose-50 p-3"><p className="text-rose-700">%30 KKEG Vergi Etkisi</p><p className="mt-1 text-base font-bold text-rose-900">{fmtTry(data.facilityPropertyMtv.kkegCorporateTaxImpactTry)}</p></div>
                <div className="rounded-lg bg-slate-900 p-3 text-white"><p className="text-slate-300">Toplam Tesis + Filo Yükü</p><p className="mt-1 text-base font-bold">{fmtTry(data.facilityPropertyMtv.totalAnnualFacilityAndFleetTaxTry)}</p></div>
              </div>
            </Card>
          )}

          {/* 7. DAMGA, KKDF, BSMV & DHV */}
          {activeMod === "stamp" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">Damga Vergisi (488), KKDF (%6), BSMV (%5) & Dijital Hizmet Vergisi (%7.5)</h2>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">Yurt İçi Sözleşme (TRY)<input type="number" value={domContractTry} onChange={(e) => setDomContractTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">İhracat Sözleşmesi (TRY — İstisna)<input type="number" value={expContractTry} onChange={(e) => setExpContractTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Vadeli İthalat KKDF Matrahı (TRY)<input type="number" value={kkdfImportTry} onChange={(e) => setKkdfImportTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Banka Finansman BSMV Matrahı (TRY)<input type="number" value={bankFinTry} onChange={(e) => setBankFinTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Dijital Hizmet Hasılatı (TRY)<input type="number" value={dhvRevTry} onChange={(e) => setDhvRevTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("STAMP_KKDF_DHV")}>Damga / KKDF / BSMV / DHV Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Ödenecek Damga</p><p className="mt-1 text-base font-bold">{fmtTry(data.stampKkdfDhv.stampTaxPayableTry)}</p></div>
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">İhracat Damga İstisnası</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtTry(data.stampKkdfDhv.stampTaxExportExemptionSavedTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">KKDF + BSMV + DHV</p><p className="mt-1 text-base font-bold">{fmtTry(data.stampKkdfDhv.kkdfCostTry + data.stampKkdfDhv.bsmvCostTry + data.stampKkdfDhv.digitalServiceTaxTry)}</p></div>
                <div className="rounded-lg bg-slate-900 p-3 text-white"><p className="text-slate-300">Toplam İşlem Vergisi</p><p className="mt-1 text-base font-bold">{fmtTry(data.stampKkdfDhv.totalTransactionTaxTry)}</p></div>
              </div>
            </Card>
          )}

          {/* 8. YURT DIŞI STOPAJ & TRANSFER FİYATLANDIRMASI */}
          {activeMod === "withholding" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">Yurt Dışı Stopaj (ÇVÖA) & Transfer Fiyatlandırması (Örtülü Kazanç Riski)</h2>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">Net Yurt Dışı Hizmet/Yazılım Ödemesi (EUR)<input type="number" value={netForeignPayEur} onChange={(e) => setNetForeignPayEur(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 pt-6 font-medium"><input type="checkbox" checked={hasResCert} onChange={(e) => setHasResCert(e.target.checked)} />Mukimlik Belgesi (ÇVÖA %10) Var</label>
                <label className="block">İlişkili Kişi Satışı (EUR)<input type="number" value={relatedSalesEur} onChange={(e) => setRelatedSalesEur(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Emsal Fiyat Sapması (%)<input type="number" value={tpDevPct} onChange={(e) => setTpDevPct(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("WITHHOLDING_TP")}>Stopaj & Transfer Fiyatlandırması Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Uygulanan Stopaj</p><p className="mt-1 text-base font-bold">%{data.withholdingTp.appliedWithholdingRatePct} ({fmtEur(data.withholdingTp.withholdingTaxEur)})</p></div>
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">ÇVÖA Tasarrufu</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtEur(data.withholdingTp.treatySavingsEur)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Örtülü Kazanç Farkı</p><p className="mt-1 text-base font-bold">{fmtEur(data.withholdingTp.tpDisguisedProfitEur)}</p></div>
                <div className="rounded-lg bg-rose-50 p-3"><p className="text-rose-700">TP Vergi + Ceza Riski</p><p className="mt-1 text-base font-bold text-rose-900">{fmtEur(data.withholdingTp.tpTaxAndPenaltyRiskEur)}</p></div>
              </div>
            </Card>
          )}

          {/* 9. AB EUDR ORMANSIZLAŞMA */}
          {activeMod === "eudr" && (
            <Card className="space-y-5 p-6">
              <h2 className="text-base font-bold text-slate-900">AB EUDR (Ormansızlaşma Tüzüğü — EU 2023/1115) Uyum & Ceza Riski</h2>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block sm:col-span-2">EUDR Kapsamlı İhracat Tutarı (EUR)<input type="number" value={eudrExportEur} onChange={(e) => setEudrExportEur(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={hasGeo} onChange={(e) => setHasGeo(e.target.checked)} />GeoJSON / Parsel Koordinatı Var</label>
                <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={hasCutoff} onChange={(e) => setHasCutoff(e.target.checked)} />31.12.2020 Ormansızlaşma Yok Kanıtı</label>
                <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={hasDds} onChange={(e) => setHasDds(e.target.checked)} />AB TRACES DDS Referansı Alındı</label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("EUDR_RISK")}>EUDR Riskini Hesapla</Button>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Uyum Skoru</p><p className="mt-1 text-base font-bold">%{data.eudr.complianceScorePct} ({data.eudr.status})</p></div>
                <div className="rounded-lg bg-rose-50 p-3"><p className="text-rose-700">Tahmini Gümrük/Ceza Riski</p><p className="mt-1 text-base font-bold text-rose-900">{fmtEur(data.eudr.estimatedExposureEur)}</p></div>
                <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">Korunan İhracat Değeri</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtEur(data.eudr.protectedValueEur)}</p></div>
              </div>
              <div className="rounded-lg bg-slate-50 p-3 text-xs">
                {data.eudr.missingControls.length === 0 ? (
                  <span className="flex items-center gap-1.5 font-medium text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Tüm EUDR kontrolleri tam.</span>
                ) : (
                  <span className="flex items-center gap-1.5 font-medium text-amber-800"><ShieldAlert className="h-4 w-4" /> Eksik Kontroller: {data.eudr.missingControls.join(", ")}</span>
                )}
              </div>
            </Card>
          )}

          {/* 10. ENFLASYON DÜZELTMESİ & AMORTİSMAN */}
          {activeMod === "inflation" && (
            <Card className="space-y-5 p-6">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  VUK Mükerrer 298 Enflasyon Düzeltmesi & Hızlandırılmış Amortisman Vergi Kalkanı
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Parasal olmayan aktifler vs. özsermaye düzeltme farkından doğan enflasyon kârı/zararı ve Azalan Bakiyeler amortisman avantajı.
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 text-xs">
                <label className="block">Parasal Olmayan Aktifler (Makine/Stok - TRY)<input type="number" value={nonMonAssetsTry} onChange={(e) => setNonMonAssetsTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Özsermaye Toplamı (TRY)<input type="number" value={equityTry} onChange={(e) => setEquityTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Yİ-ÜFE Düzeltme Oranı (%)<input type="number" value={yiUfePct} onChange={(e) => setYiUfePct(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                <label className="block">Yeni Makine-Teçhizat Yatırımı (TRY)<input type="number" value={machineryTry} onChange={(e) => setMachineryTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
              </div>
              <Button disabled={isModB || busy} onClick={() => void runTax("INFLATION_DEPRECIATION")}>
                Enflasyon Düzeltmesi & Amortisman Hesapla
              </Button>
              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Net Enflasyon Kâr/Zararı</p><p className="mt-1 text-base font-bold">{fmtTry(data.inflationDepreciation.netInflationProfitOrLossTry)}</p></div>
                <div className="rounded-lg bg-rose-50 p-3"><p className="text-rose-700">Enflasyon KVK Etkisi (%25)</p><p className="mt-1 text-base font-bold text-rose-900">{fmtTry(data.inflationDepreciation.inflationTaxImpactTry)}</p></div>
                <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Hızlandırılmış Amortisman</p><p className="mt-1 text-base font-bold">{fmtTry(data.inflationDepreciation.acceleratedFirstYearDepreciationTry)}</p></div>
                <div className="rounded-lg bg-emerald-600 p-3 text-white"><p className="text-emerald-100">Amortisman Vergi Kalkanı</p><p className="mt-1 text-base font-bold">{fmtTry(data.inflationDepreciation.acceleratedTaxShieldGainTry)}</p></div>
              </div>
            </Card>
          )}

          {/* 11. BEYAN TAKVİMİ & GECİKME ZAMMI */}
          {activeMod === "calendar" && (
            <div className="space-y-6">
              <Card className="p-6">
                <h2 className="text-base font-bold text-slate-900">
                  2026–2027 Resmî Vergi & Uyum Beyan Takvimi (GİB / SGK / AB / KGK)
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Beyanname / Rapor</th>
                        <th className="py-2 pr-3">Kurum</th>
                        <th className="py-2 pr-3">Dönem</th>
                        <th className="py-2 pr-3">Son Tarih</th>
                        <th className="py-2 pr-3">Dayanak</th>
                        <th className="py-2">Durum</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {CORPORATE_TAX_CALENDAR.map((c) => (
                        <tr key={c.id}>
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">{c.titleTr}</td>
                          <td className="py-2.5 pr-3">{c.authority}</td>
                          <td className="py-2.5 pr-3">{c.frequency}</td>
                          <td className="py-2.5 pr-3 font-mono">{c.nextDueDate}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{c.lawRef}</td>
                          <td className="py-2.5">
                            <Badge variant={c.status === "KRİTİK" ? "danger" : c.status === "YAKLAŞIYOR" ? "warning" : "outline"}>
                              {c.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="space-y-4 p-6">
                <h3 className="text-sm font-bold text-slate-900">
                  6183 Md. 51 Gecikme Zammı (%4.5/ay) & VUK 371 Pişmanlık Tasarruf Simülatörü
                </h3>
                <div className="grid gap-4 sm:grid-cols-3 text-xs">
                  <label className="block">Vergi Aslı (TRY)<input type="number" value={lateTaxPrincipalTry} onChange={(e) => setLateTaxPrincipalTry(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                  <label className="block">Gecikme Süresi (Gün)<input type="number" value={daysLate} onChange={(e) => setDaysLate(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
                  <label className="flex items-center gap-2 pt-6 font-medium"><input type="checkbox" checked={useVuk371} onChange={(e) => setUseVuk371(e.target.checked)} />VUK 371 Pişmanlık ile Beyan</label>
                </div>
                <div className="grid gap-3 sm:grid-cols-4 text-xs">
                  <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Gecikme Zammı (%4.5/ay)</p><p className="mt-1 text-base font-bold">{fmtTry(lateResult.lateInterestTry)}</p></div>
                  <div className="rounded-lg bg-rose-50 p-3"><p className="text-rose-700">Vergi Ziyaı Cezası</p><p className="mt-1 text-base font-bold text-rose-900">{fmtTry(lateResult.taxLossPenaltyTry)}</p></div>
                  <div className="rounded-lg bg-emerald-50 p-3"><p className="text-emerald-700">VUK 371 Ceza Tasarrufu</p><p className="mt-1 text-base font-bold text-emerald-900">{fmtTry(lateResult.penaltySavedByVuk371Try)}</p></div>
                  <div className="rounded-lg bg-slate-900 p-3 text-white"><p className="text-slate-300">Toplam Ödenecek</p><p className="mt-1 text-base font-bold">{fmtTry(lateResult.totalPayableWithDelayTry)}</p></div>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
