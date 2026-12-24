/**
 * AB SKDM (CBAM) İletişim Şablonu — Deterministik XML ve JSON dışa aktarım.
 * (AB) 2023/956 & Uygulama Tüzüğü (AB) 2023/1773 uyumlu yapılandırılmış özet.
 */
import { XMLBuilder } from "fast-xml-parser";
import type { CbamCostResult, ProductEmbeddedResult } from "./cbam";

export interface CbamExportProductLine {
  sku: string;
  nameEn: string;
  cnCode: string;
  installationId: string;
  unLocode: string;
  country: string;
  annualProductionTonnes: number;
  exportedToEuTonnes: number;
  see: ProductEmbeddedResult;
  cost: CbamCostResult;
}

export interface CbamExportInput {
  reportingYear: number;
  reportingQuarter?: number;
  declarantName: string;
  declarantVkn: string;
  declarantCountry: string;
  euEtsPriceEur: number;
  trEtsPriceEur: number;
  trFreeAllocationShare: number;
  engineVersion: string;
  factorVersion: string;
  generatedAtIso: string;
  products: CbamExportProductLine[];
}

const xmlBuilder = new XMLBuilder({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  format: true,
  indentBy: "  ",
});

export function buildCbamExportJson(input: CbamExportInput) {
  const totalExportedT = input.products.reduce((s, p) => s + p.exportedToEuTonnes, 0);
  const totalEmbeddedTco2 = input.products.reduce((s, p) => s + p.cost.embeddedTco2, 0);
  const totalNetCostEur = input.products.reduce((s, p) => s + p.cost.netCbamCostEur, 0);
  const totalArticle9DeductionEur = input.products.reduce(
    (s, p) => s + p.cost.article9DeductionEur,
    0,
  );
  const totalSavingsEur = input.products.reduce((s, p) => s + p.cost.savingsVsDefaultEur, 0);

  return {
    schemaVersion: "CBAM-COMM-2026.1",
    engineVersion: input.engineVersion,
    factorVersion: input.factorVersion,
    generatedAt: input.generatedAtIso,
    reportingPeriod: {
      year: input.reportingYear,
      quarter: input.reportingQuarter ?? null,
    },
    operator: {
      legalName: input.declarantName,
      taxIdVkn: input.declarantVkn,
      country: input.declarantCountry,
    },
    carbonPriceParameters: {
      euEtsPriceEurPerTco2: input.euEtsPriceEur,
      trEtsPriceEurPerTco2: input.trEtsPriceEur,
      trFreeAllocationShare: input.trFreeAllocationShare,
    },
    totals: {
      exportedToEuTonnes: Number(totalExportedT.toFixed(4)),
      embeddedTco2: Number(totalEmbeddedTco2.toFixed(4)),
      article9DeductionEur: Number(totalArticle9DeductionEur.toFixed(2)),
      netCbamCostEur: Number(totalNetCostEur.toFixed(2)),
      savingsVsEuDefaultEur: Number(totalSavingsEur.toFixed(2)),
    },
    goods: input.products.map((p) => ({
      sku: p.sku,
      cnCode: p.cnCode,
      description: p.nameEn,
      installation: {
        installationId: p.installationId,
        unLocode: p.unLocode,
        country: p.country,
      },
      quantities: {
        productionTonnes: p.annualProductionTonnes,
        exportedToEuTonnes: p.exportedToEuTonnes,
      },
      specificEmbeddedEmissions: p.see,
      financialSummary: p.cost,
    })),
  };
}

export function buildCbamExportXml(input: CbamExportInput): string {
  const payload = buildCbamExportJson(input);
  const xmlObj = {
    "?xml": { "@_version": "1.0", "@_encoding": "UTF-8" },
    CBAMCommunicationReport: {
      "@_xmlns": "urn:eu:cbam:communication:2026:v1",
      "@_schemaVersion": payload.schemaVersion,
      Metadata: {
        EngineVersion: payload.engineVersion,
        FactorVersion: payload.factorVersion,
        GeneratedAt: payload.generatedAt,
        ReportingYear: payload.reportingPeriod.year,
        ReportingQuarter: payload.reportingPeriod.quarter ?? "ANNUAL",
      },
      Operator: {
        LegalName: payload.operator.legalName,
        TaxIdentifierVKN: payload.operator.taxIdVkn,
        CountryCode: payload.operator.country,
      },
      CarbonPriceAssumptions: {
        EuEtsPriceEur: payload.carbonPriceParameters.euEtsPriceEurPerTco2,
        TrEtsPriceEur: payload.carbonPriceParameters.trEtsPriceEurPerTco2,
        TrFreeAllocationShare: payload.carbonPriceParameters.trFreeAllocationShare,
      },
      Totals: {
        ExportedToEuTonnes: payload.totals.exportedToEuTonnes,
        TotalEmbeddedTco2e: payload.totals.embeddedTco2,
        Article9DeductionEur: payload.totals.article9DeductionEur,
        NetCbamLiabilityEur: payload.totals.netCbamCostEur,
        SavingsVsDefaultEur: payload.totals.savingsVsEuDefaultEur,
      },
      ImportedGoods: {
        GoodItem: payload.goods.map((g) => ({
          SKU: g.sku,
          CNCode: g.cnCode,
          Description: g.description,
          Installation: {
            InstallationID: g.installation.installationId,
            UNLOCODE: g.installation.unLocode,
            Country: g.installation.country,
          },
          ExportedTonnes: g.quantities.exportedToEuTonnes,
          SpecificEmbeddedEmissions: {
            DirectSEE: g.specificEmbeddedEmissions.directSeeTco2PerT,
            IndirectSEE: g.specificEmbeddedEmissions.indirectSeeTco2PerT,
            PrecursorSEE: g.specificEmbeddedEmissions.precursorSeeTco2PerT,
            TotalSEE: g.specificEmbeddedEmissions.totalSeeTco2PerT,
          },
          CBAMFinancials: {
            EmbeddedTco2e: g.financialSummary.embeddedTco2,
            ObligationShare: g.financialSummary.obligationShare,
            ObligatedTco2e: g.financialSummary.obligatedTco2,
            GrossCbamCostEur: g.financialSummary.grossCbamCostEur,
            Article9DeductionEur: g.financialSummary.article9DeductionEur,
            NetCbamCostEur: g.financialSummary.netCbamCostEur,
            DefaultScenarioNetEur: g.financialSummary.defaultScenario.netCbamCostEur,
            SavingsVsDefaultEur: g.financialSummary.savingsVsDefaultEur,
          },
        })),
      },
    },
  };
  return xmlBuilder.build(xmlObj);
}
