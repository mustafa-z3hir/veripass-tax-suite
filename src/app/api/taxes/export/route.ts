import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { appendAuditLog } from "@/lib/audit/ledger.server";
import { getConsolidatedTaxSuite } from "@/lib/domain/taxes/defaults";
import { assertCan } from "@/lib/rbac";
import { getSessionContext } from "@/lib/session";

export async function GET(req: Request) {
  try {
    const ctx = await getSessionContext(req);
    assertCan(ctx.mode, "DATA_READ");

    const { searchParams } = new URL(req.url);
    const format = searchParams.get("format") === "json" ? "json" : "csv";

    const products = await prisma.product.findMany({
      where: { tenantId: ctx.tenant.id },
      select: { annualEuExportT: true },
    });
    const totalExportT = products.reduce((s, p) => s + p.annualEuExportT, 0);

    const taxSuite = await getConsolidatedTaxSuite({
      tenantId: ctx.tenant.id,
      sector: ctx.tenant.sector,
      isBistListed: ctx.tenant.isBistListed,
      totalExportT,
    });

    await appendAuditLog(prisma, {
      tenantId: ctx.tenant.id,
      actorId: ctx.user.id,
      actorMode: ctx.mode,
      action: "TAX_SUITE.EXPORTED",
      entityType: "Tenant",
      entityId: ctx.tenant.id,
      payload: { format },
    });

    if (format === "json") {
      return new NextResponse(
        JSON.stringify(
          {
            tenant: ctx.tenant,
            exportedAt: new Date().toISOString(),
            taxSuite,
          },
          null,
          2,
        ),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": `attachment; filename="veripass_vergi_ozeti_${ctx.tenant.slug}.json"`,
          },
        },
      );
    }

    const rows = [
      ["Modül", "Kalem", "Tutar", "Birim"],
      ["Kurumlar Vergisi", "Ödenecek TR KVK", taxSuite.corporatePillar2.finalDomesticTaxTry, "TRY"],
      ["Kurumlar Vergisi", "Pillar Two Top-Up (%15)", taxSuite.corporatePillar2.pillar2TopUpEur, "EUR"],
      ["Bordro & SGK", "Yıllık İşveren Maliyeti", taxSuite.payrollSgk.totalAnnualEmployerCostTry, "TRY"],
      ["Bordro & SGK", "5 Puan SGK Teşvik Tasarrufu", taxSuite.payrollSgk.fivePointDiscountSavedTry, "TRY"],
      ["KDV / ÖTV / Gümrük", "Toplam İade ve A.TR Kazancı", taxSuite.tradeExcise.totalTaxBenefitEur, "EUR"],
      ["Ar-Ge & Teşvik", "Toplam Teşvik Kazancı", taxSuite.incentivesRd.totalIncentiveBenefitTry, "TRY"],
      ["Enflasyon & Amortisman", "Net Enflasyon Kar/Zarar", taxSuite.inflationDepreciation.netInflationProfitOrLossTry, "TRY"],
      ["Enflasyon & Amortisman", "Hızlandırılmış Amortisman Kalkanı", taxSuite.inflationDepreciation.acceleratedTaxShieldGainTry, "TRY"],
      ["GEKAP & AB Plastik", "Toplam Yük", taxSuite.gekapPlastic.totalCombinedEur, "EUR"],
      ["Tesis & Filo MTV", "OSB Emlak Muafiyeti Tasarrufu", taxSuite.facilityPropertyMtv.osbExemptionSavedTry, "TRY"],
      ["Damga/KKDF/DHV", "Toplam İşlem Vergisi", taxSuite.stampKkdfDhv.totalTransactionTaxTry, "TRY"],
      ["Stopaj & TP", "ÇVÖA Tasarrufu", taxSuite.withholdingTp.treatySavingsEur, "EUR"],
      ["AB EUDR", "Tahmini Risk", taxSuite.eudr.estimatedExposureEur, "EUR"],
    ];
    const csv = "\uFEFF" + rows.map((r) => r.join(";")).join("\n");

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="veripass_vergi_ozeti_${ctx.tenant.slug}.csv"`,
      },
    });
  } catch (e) {
    const msg = (e as Error).message;
    return NextResponse.json(
      { error: msg },
      { status: msg.includes("Yetki reddedildi") ? 403 : 500 },
    );
  }
}
