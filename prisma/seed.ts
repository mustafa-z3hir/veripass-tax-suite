import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaClient, type Prisma } from "@prisma/client";
import { appendAuditLog } from "../src/lib/audit/ledger.server";
import { canonicalJson, payloadHash, sha256Hex } from "../src/lib/audit/ledger";
import {
  computeCbamCost,
  computeFacilityEmissions,
  computeProductSee,
} from "../src/lib/domain/cbam";
import { DEFAULT_FACTORS } from "../src/lib/domain/factors";
import { parseUblInvoice } from "../src/lib/domain/ubl";

const prisma = new PrismaClient();
const ENGINE_VERSION = "cbam-engine-2026.12-v1";

function hashSupplierToken(rawToken: string): string {
  const pepper = process.env.SUPPLIER_TOKEN_PEPPER ?? "change-me-in-production";
  return createHash("sha256").update(`${pepper}:${rawToken}`).digest("hex");
}

async function clearDatabase() {
  // Bağımlılık sırasına göre temizlik
  await prisma.auditFinding.deleteMany();
  await prisma.sampleSelection.deleteMany();
  await prisma.assuranceEngagement.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.supplierSubmission.deleteMany();
  await prisma.supplierAccessToken.deleteMany();
  await prisma.digitalProductPassport.deleteMany();
  await prisma.calculationRun.deleteMany();
  await prisma.carbonPriceScenario.deleteMany();
  await prisma.invoiceLine.deleteMany();
  await prisma.invoice.deleteMany();
  await prisma.aiExtraction.deleteMany();
  await prisma.document.deleteMany();
  await prisma.bomComponent.deleteMany();
  await prisma.product.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.facilityActivity.deleteMany();
  await prisma.facility.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.user.deleteMany();
  await prisma.tenant.deleteMany();
}

async function main() {
  console.log("VERIPASS Compliance Suite seed başlatılıyor...");
  await clearDatabase();

  const baseTime = new Date("2026-04-10T09:00:00.000Z").getTime();
  let tick = 0;
  const nextTime = () => new Date(baseTime + tick++ * 60_000);

  // =========================================================================
  // 1. KULLANICILAR & TENANT'LAR
  // =========================================================================
  const [userCorpAnadolu, userAuditorAnadolu, userCorpEge, userAuditorEge] = await Promise.all([
    prisma.user.create({
      data: {
        email: "zeynep.demir@anadolumetal.com.tr",
        fullName: "Zeynep Demir",
        title: "Sürdürülebilirlik ve Mali İşler Direktörü (CFO)",
        locale: "tr",
      },
    }),
    prisma.user.create({
      data: {
        email: "ahmet.yilmaz@veripass.example.com",
        fullName: "Ahmet Yılmaz, CPA",
        title: "Bağımsız Güvence Denetimi Sorumlu Ortak (GDS 3000)",
        locale: "tr",
      },
    }),
    prisma.user.create({
      data: {
        email: "selin.kaya@egetekstil.com.tr",
        fullName: "Selin Kaya",
        title: "İhracat & ESG Uyum Müdürü",
        locale: "tr",
      },
    }),
    prisma.user.create({
      data: {
        email: "mehmet.ozturk@veripass.example.com",
        fullName: "Mehmet Öztürk",
        title: "VERIPASS Kıdemli ESG Denetçisi",
        locale: "en",
      },
    }),
  ]);

  const anadolu = await prisma.tenant.create({
    data: {
      slug: "anadolu-metal",
      legalName: "Anadolu Metal ve Otomotiv Sanayi A.Ş.",
      vkn: "1234567890",
      city: "Kocaeli",
      district: "Gebze OSB",
      country: "TR",
      sector: "IRON_STEEL",
      isBistListed: true,
      defaultLocale: "tr",
      gs1CompanyPrefix: "08690001",
    },
  });

  const ege = await prisma.tenant.create({
    data: {
      slug: "ege-tekstil",
      legalName: "Ege Tekstil İhracat A.Ş.",
      vkn: "9876543210",
      city: "Denizli",
      district: "Denizli OSB",
      country: "TR",
      sector: "TEXTILE",
      isBistListed: false,
      defaultLocale: "tr",
      gs1CompanyPrefix: "08690002",
    },
  });

  await prisma.membership.createMany({
    data: [
      {
        userId: userCorpAnadolu.id,
        tenantId: anadolu.id,
        role: "CORPORATE_ADMIN",
        mode: "CORPORATE_MODE",
      },
      {
        userId: userAuditorAnadolu.id,
        tenantId: anadolu.id,
        role: "ASSURANCE_LEAD_AUDITOR",
        mode: "ASSURANCE_AUDIT_MODE",
      },
      {
        userId: userCorpEge.id,
        tenantId: ege.id,
        role: "CORPORATE_ADMIN",
        mode: "CORPORATE_MODE",
      },
      {
        userId: userAuditorEge.id,
        tenantId: ege.id,
        role: "ASSURANCE_AUDITOR",
        mode: "ASSURANCE_AUDIT_MODE",
      },
    ],
  });

  // =========================================================================
  // 2. ANADOLU METAL — TESİS, TEDARİKÇİLER, ÜRÜNLER & BOM
  // =========================================================================
  const gebzeFacility = await prisma.facility.create({
    data: {
      tenantId: anadolu.id,
      name: "Gebze OSB Çelik Şekillendirme ve Bağlantı Elemanları Tesisi",
      installationId: "TR-CBAM-INST-34101",
      unLocode: "TRGEB",
      address: "İhsaniye Mah. Gebze OSB 400. Sok. No:18",
      city: "Kocaeli",
      country: "TR",
      latitude: 40.8245,
      longitude: 29.4412,
      maskOnPublicDpp: false,
      inTrEts: true,
    },
  });

  const anadoluActivityInput = {
    electricityMwh: 18500,
    naturalGasSm3: 2_400_000,
    dieselLitre: 145_000,
    processTco2: 3200,
  };

  await prisma.facilityActivity.create({
    data: {
      facilityId: gebzeFacility.id,
      periodYear: 2026,
      periodQuarter: null,
      ...anadoluActivityInput,
      renewableMwh: 4200,
      source: "SEED",
    },
  });

  const [supEregli, supIzdemir, supMarmaraAlu] = await Promise.all([
    prisma.supplier.create({
      data: {
        tenantId: anadolu.id,
        legalName: "Ereğli Yassı Çelik Üretim A.Ş.",
        vkn: "3840192837",
        country: "TR",
        contactName: "Kemal Aksoy",
        contactEmail: "esg@ereglisample.com.tr",
        materialName: "Sıcak Haddelenmiş Rulo Sac (HRC)",
        cnCode: "72083900",
      },
    }),
    prisma.supplier.create({
      data: {
        tenantId: anadolu.id,
        legalName: "İzdemir Ark Ocağı Çelik A.Ş.",
        vkn: "4920183746",
        country: "TR",
        contactName: "Deniz Arslan",
        contactEmail: "cbam@izdemirsample.com.tr",
        materialName: "Alaşımlı Filmaşin Çubuk (EAF)",
        cnCode: "72279095",
      },
    }),
    prisma.supplier.create({
      data: {
        tenantId: anadolu.id,
        legalName: "Marmara Alüminyum Ekstrüzyon Ltd. Şti.",
        vkn: "5019283745",
        country: "TR",
        contactName: "Bora Çelik",
        contactEmail: "kalite@marmaraalusample.com.tr",
        materialName: "İkincil Alüminyum Profil",
        cnCode: "76042990",
      },
    }),
  ]);

  const prodHrc = await prisma.product.create({
    data: {
      tenantId: anadolu.id,
      facilityId: gebzeFacility.id,
      sku: "AM-HRC-7208",
      nameTr: "Sıcak Haddelenmiş Otomotiv Şasi Sacı (S235JR)",
      nameEn: "Hot-Rolled Automotive Chassis Steel Coil (S235JR)",
      cnCode: "72083900",
      gtin: "08690001000011",
      sector: "IRON_STEEL",
      annualProductionT: 12000,
      annualEuExportT: 7500,
      allocationShare: 0.65,
      recycledContentPct: 28,
      composition: [
        { material: "Demir (Fe)", materialEn: "Iron (Fe)", pct: 98.4 },
        { material: "Manganez (Mn)", materialEn: "Manganese (Mn)", pct: 1.1 },
        { material: "Karbon & İz Elementler", materialEn: "Carbon & Trace", pct: 0.5 },
      ],
      circularityInfo: {
        recyclabilityPct: 96,
        repairabilityScore: "A",
        dismantlingNoteTr: "Hurda sınıfı E3/E8 olarak elektrik ark ocağında %100 yeniden ergitilebilir.",
        dismantlingNoteEn: "100% remeltable in EAF under scrap grade E3/E8.",
      },
      bom: {
        create: [
          {
            supplierId: supEregli.id,
            name: "Ham Çelik Kütük / Slab (BOF+EAF Karışık)",
            cnCode: "72071210",
            tonnesPerTonneProduct: 1.04,
            seeTco2PerT: 1.18,
            seeSource: "SUPPLIER_VERIFIED",
          },
        ],
      },
    },
    include: { bom: true },
  });

  const prodBolt = await prisma.product.create({
    data: {
      tenantId: anadolu.id,
      facilityId: gebzeFacility.id,
      sku: "AM-BLT-7318",
      nameTr: "Yüksek Dayanımlı Otomotiv Şasi Cıvatası (M12x60, 10.9)",
      nameEn: "High-Tensile Automotive Chassis Bolt (M12x60, Grade 10.9)",
      cnCode: "73181590",
      gtin: "08690001000028",
      sector: "AUTOMOTIVE_PARTS",
      annualProductionT: 4800,
      annualEuExportT: 3600,
      allocationShare: 0.35,
      recycledContentPct: 62,
      composition: [
        { material: "Alaşımlı Çelik (42CrMo4)", materialEn: "Alloy Steel (42CrMo4)", pct: 98.8 },
        { material: "Çinko-Nikel Kaplama", materialEn: "Zinc-Nickel Coating", pct: 1.2 },
      ],
      circularityInfo: {
        recyclabilityPct: 92,
        repairabilityScore: "A",
        dismantlingNoteTr: "Standart M12 altıgen baş; tahribatsız söküm ve yeniden kullanım uyumlu.",
        dismantlingNoteEn: "Standard M12 hex head; compatible with non-destructive disassembly.",
      },
      bom: {
        create: [
          {
            supplierId: supIzdemir.id,
            name: "EAF Alaşımlı Filmaşin Çubuk",
            cnCode: "72279095",
            tonnesPerTonneProduct: 1.06,
            seeTco2PerT: 0.74,
            seeSource: "SUPPLIER_VERIFIED",
          },
          {
            supplierId: supMarmaraAlu.id,
            name: "Yüzey Kaplama & Alüminyum Ara Pul",
            cnCode: "76042990",
            tonnesPerTonneProduct: 0.02,
            seeTco2PerT: 3.1,
            seeSource: "SUPPLIER_DECLARED",
          },
        ],
      },
    },
    include: { bom: true },
  });

  // =========================================================================
  // 3. ANADOLU METAL — ÖRNEK UBL-TR XML BELGELERİ & FATURALARI
  // =========================================================================
  const samplesDir = join(__dirname, "..", "samples");
  const sampleFiles = [
    { fileName: "elektrik_faturasi_ubl.xml", kind: "EINVOICE_XML" as const },
    { fileName: "celik_hammadde_ubl.xml", kind: "EINVOICE_XML" as const },
  ];

  for (const sf of sampleFiles) {
    const xml = readFileSync(join(samplesDir, sf.fileName), "utf8");
    const docHash = sha256Hex(xml);
    const parsed = parseUblInvoice(xml);

    const doc = await prisma.document.create({
      data: {
        tenantId: anadolu.id,
        kind: sf.kind,
        source: "SEED",
        fileName: sf.fileName,
        mimeType: "application/xml",
        sizeBytes: Buffer.byteLength(xml, "utf8"),
        sha256: docHash,
        content: xml,
        uploadedBy: userCorpAnadolu.id,
      },
    });

    await appendAuditLog(prisma, {
      tenantId: anadolu.id,
      actorId: userCorpAnadolu.id,
      actorMode: "CORPORATE_MODE",
      action: "DOCUMENT.INGESTED",
      entityType: "Document",
      entityId: doc.id,
      createdAt: nextTime(),
      payload: { fileName: sf.fileName, sha256: docHash, kind: sf.kind },
    });

    const inv = await prisma.invoice.create({
      data: {
        tenantId: anadolu.id,
        documentId: doc.id,
        facilityId: gebzeFacility.id,
        invoiceNo: parsed.invoiceId,
        uuid: parsed.uuid,
        profileId: parsed.profileId,
        issueDate: new Date(parsed.issueDate || "2026-03-31"),
        supplierName: parsed.supplierName,
        supplierVkn: parsed.supplierVkn,
        customerName: parsed.customerName,
        customerVkn: parsed.customerVkn,
        currency: parsed.currency,
        payableAmount: parsed.payableAmount,
      },
    });

    for (const line of parsed.lines) {
      const linePayload = {
        invoiceNo: parsed.invoiceId,
        lineNo: line.lineId,
        description: line.description,
        quantity: line.quantity,
        unitCode: line.unitCode,
        category: line.category,
        normalizedQuantity: line.normalizedQuantity,
        normalizedUnit: line.normalizedUnit,
      };
      const lHash = payloadHash(linePayload);
      const createdLine = await prisma.invoiceLine.create({
        data: {
          invoiceId: inv.id,
          lineNo: line.lineId,
          description: line.description,
          quantity: line.quantity,
          unitCode: line.unitCode,
          amount: line.amount,
          currency: line.currency,
          cnCode: line.gtip,
          category: line.category,
          normalizedQuantity: line.normalizedQuantity,
          normalizedUnit: line.normalizedUnit,
          confidence: line.confidence,
          classifierReason: line.reason,
          reviewStatus: line.needsReview ? "PENDING_REVIEW" : "AUTO_ACCEPTED",
          lineHash: lHash,
        },
      });

      await appendAuditLog(prisma, {
        tenantId: anadolu.id,
        actorId: userCorpAnadolu.id,
        actorMode: "CORPORATE_MODE",
        action: line.needsReview ? "INVOICE_LINE.FLAGGED_FOR_REVIEW" : "INVOICE_LINE.CLASSIFIED",
        entityType: "InvoiceLine",
        entityId: createdLine.id,
        createdAt: nextTime(),
        payload: { ...linePayload, confidence: line.confidence, lineHash: lHash },
      });
    }
  }

  // =========================================================================
  // 4. ANADOLU METAL — DETERMİNİSTİK HESAPLAMA KOŞULARI & SENARYOLAR
  // =========================================================================
  await prisma.carbonPriceScenario.createMany({
    data: [
      {
        tenantId: anadolu.id,
        name: "2026 Baz Senaryo (AB ETS 85€ / TR-ETS 25€)",
        year: 2026,
        euEtsPriceEur: 85,
        trEtsPriceEur: 25,
        trFreeAllocationShare: 0.0,
        isDefault: true,
      },
      {
        tenantId: anadolu.id,
        name: "2030 Yüksek Karbon Senaryosu (AB ETS 110€ / TR-ETS 40€)",
        year: 2030,
        euEtsPriceEur: 110,
        trEtsPriceEur: 40,
        trFreeAllocationShare: 0.2,
        isDefault: false,
      },
    ],
  });

  const facEmissions = computeFacilityEmissions(anadoluActivityInput, DEFAULT_FACTORS);
  const facRun = await prisma.calculationRun.create({
    data: {
      tenantId: anadolu.id,
      kind: "FACILITY_EMISSIONS",
      facilityId: gebzeFacility.id,
      periodYear: 2026,
      engineVersion: ENGINE_VERSION,
      factorVersion: DEFAULT_FACTORS.version,
      inputs: anadoluActivityInput,
      outputs: facEmissions as unknown as Prisma.InputJsonValue,
      inputHash: payloadHash(anadoluActivityInput),
      outputHash: payloadHash(facEmissions),
      createdBy: userCorpAnadolu.id,
    },
  });

  await appendAuditLog(prisma, {
    tenantId: anadolu.id,
    actorId: userCorpAnadolu.id,
    actorMode: "CORPORATE_MODE",
    action: "CALCULATION.FACILITY_EMISSIONS",
    entityType: "CalculationRun",
    entityId: facRun.id,
    createdAt: nextTime(),
    payload: {
      facilityId: gebzeFacility.id,
      engineVersion: ENGINE_VERSION,
      factorVersion: DEFAULT_FACTORS.version,
      directTco2: facEmissions.directTco2,
      indirectTco2: facEmissions.indirectTco2,
    },
  });

  const productRuns: Record<string, { see: ReturnType<typeof computeProductSee>; runId: string }> = {};

  for (const prod of [prodHrc, prodBolt]) {
    const seeInput = {
      allocationShare: prod.allocationShare,
      productionTonnes: prod.annualProductionT,
      precursors: prod.bom.map((b) => ({
        name: b.name,
        tonnesPerTonneProduct: b.tonnesPerTonneProduct,
        seeTco2PerT: b.seeTco2PerT,
      })),
    };
    const seeOut = computeProductSee(facEmissions, seeInput);
    const cbamInput = {
      cnCode: prod.cnCode,
      exportedTonnes: prod.annualEuExportT,
      actualSeeTco2PerT: seeOut.totalSeeTco2PerT,
      euEtsPriceEur: 85,
      trEtsPriceEur: 25,
      trFreeAllocationShare: 0,
      year: 2026,
    };
    const cbamOut = computeCbamCost(cbamInput);

    const run = await prisma.calculationRun.create({
      data: {
        tenantId: anadolu.id,
        kind: "CBAM_COST",
        productId: prod.id,
        facilityId: gebzeFacility.id,
        periodYear: 2026,
        engineVersion: ENGINE_VERSION,
        factorVersion: DEFAULT_FACTORS.version,
        inputs: { seeInput, cbamInput } as unknown as Prisma.InputJsonValue,
        outputs: { seeOut, cbamOut } as unknown as Prisma.InputJsonValue,
        inputHash: payloadHash({ seeInput, cbamInput }),
        outputHash: payloadHash({ seeOut, cbamOut }),
        createdBy: userCorpAnadolu.id,
      },
    });

    await appendAuditLog(prisma, {
      tenantId: anadolu.id,
      actorId: userCorpAnadolu.id,
      actorMode: "CORPORATE_MODE",
      action: "CALCULATION.CBAM_COST",
      entityType: "CalculationRun",
      entityId: run.id,
      createdAt: nextTime(),
      payload: {
        sku: prod.sku,
        cnCode: prod.cnCode,
        totalSeeTco2PerT: seeOut.totalSeeTco2PerT,
        netCbamCostEur: cbamOut.netCbamCostEur,
        savingsVsDefaultEur: cbamOut.savingsVsDefaultEur,
      },
    });

    productRuns[prod.id] = { see: seeOut, runId: run.id };
  }

  // =========================================================================
  // 5. ANADOLU METAL — 2 CANLI QR DİJİTAL ÜRÜN PASAPORTU (DPP)
  // =========================================================================
  const dppSpecs = [
    { prod: prodHrc, batchNo: "LOT-2026-03A", verified: true, prodDate: "2026-03-28" },
    { prod: prodBolt, batchNo: "LOT-2026-04B", verified: true, prodDate: "2026-04-05" },
  ];

  for (const spec of dppSpecs) {
    const gtin = spec.prod.gtin!;
    const path = `/dpp/01/${gtin}/10/${spec.batchNo}`;
    const seeVal = productRuns[spec.prod.id].see.totalSeeTco2PerT;
    const dppBody = {
      gtin,
      batchNo: spec.batchNo,
      cnCode: spec.prod.cnCode,
      embeddedTco2PerT: seeVal,
      recycledContentPct: spec.prod.recycledContentPct,
      carbonVerified: spec.verified,
    };
    const pHash = sha256Hex(canonicalJson(dppBody));

    const dpp = await prisma.digitalProductPassport.create({
      data: {
        tenantId: anadolu.id,
        productId: spec.prod.id,
        calculationRunId: productRuns[spec.prod.id].runId,
        gtin,
        batchNo: spec.batchNo,
        digitalLinkPath: path,
        status: "PUBLISHED",
        productionDate: new Date(spec.prodDate),
        embeddedTco2PerT: seeVal,
        carbonVerified: spec.verified,
        recycledContentPct: spec.prod.recycledContentPct,
        composition: spec.prod.composition ?? undefined,
        payloadHash: pHash,
        publishedAt: nextTime(),
      },
    });

    await appendAuditLog(prisma, {
      tenantId: anadolu.id,
      actorId: userCorpAnadolu.id,
      actorMode: "CORPORATE_MODE",
      action: "DPP.PUBLISHED",
      entityType: "DigitalProductPassport",
      entityId: dpp.id,
      createdAt: nextTime(),
      payload: { digitalLinkPath: path, payloadHash: pHash },
    });
  }

  // =========================================================================
  // 6. ZERO-LOGIN TEDARİKÇİ LİNKİ & TİCARİ SIR KALKANI ÖRNEĞİ
  // =========================================================================
  const demoRawToken = "demo-supplier-token-anadolu-2026";
  const supToken = await prisma.supplierAccessToken.create({
    data: {
      tenantId: anadolu.id,
      supplierId: supEregli.id,
      tokenHash: hashSupplierToken(demoRawToken),
      tokenPrefix: demoRawToken.slice(0, 8),
      requestedCn: "72083900",
      message:
        "2026 Q1 sıcak haddelenmiş rulo sac sevkiyatı için EN 10204 3.1 sertifikası ve gömülü emisyon katsayısı (tCO2e/ton) talebi.",
      expiresAt: new Date("2027-04-01T00:00:00.000Z"),
      createdBy: userCorpAnadolu.id,
    },
  });

  const supSub = await prisma.supplierSubmission.create({
    data: {
      tokenId: supToken.id,
      supplierId: supEregli.id,
      cnCode: "72083900",
      declaredSeeTco2PerT: 1.18,
      tradeSecretShield: true,
      confidentialPayload: {
        unitPriceEur: 695,
        scrapMixPct: 34,
        cokeRateKgPerTon: 410,
        note: "TİCARİ SIR: Alıcıya kesinlikle gösterilmez",
      },
      verificationNote: "EN 10204 3.1 Sertifika No: ER-2026-88412 ile doğrulandı.",
      status: "APPROVED",
      reviewedBy: userCorpAnadolu.id,
      reviewedAt: nextTime(),
    },
  });

  await appendAuditLog(prisma, {
    tenantId: anadolu.id,
    actorId: `supplier:${supEregli.id}`,
    actorMode: "SUPPLIER",
    action: "SUPPLIER.SUBMISSION_APPROVED",
    entityType: "SupplierSubmission",
    entityId: supSub.id,
    createdAt: nextTime(),
    payload: {
      supplierId: supEregli.id,
      cnCode: "72083900",
      declaredSeeTco2PerT: 1.18,
      tradeSecretShield: true,
    },
  });

  // =========================================================================
  // 7. MOD B — GDS 3000 GÜVENCE DENETİMİ ODASI & BULGULAR
  // =========================================================================
  const engagement = await prisma.assuranceEngagement.create({
    data: {
      tenantId: anadolu.id,
      code: "VP-GD-2026-014",
      standard: "GDS_3000",
      level: "LIMITED",
      periodYear: 2026,
      scope: "2026 Q1-Q2 AB CBAM Gömülü Emisyon Beyanı ve KGK TSRS 2 Scope 1-2 Metrikleri",
      leadAuditorEmail: userAuditorAnadolu.email,
      status: "FIELDWORK",
      independenceConfirmedAt: new Date("2026-03-01T08:30:00.000Z"),
    },
  });

  const finding1 = await prisma.auditFinding.create({
    data: {
      tenantId: anadolu.id,
      engagementId: engagement.id,
      authorId: userAuditorAnadolu.id,
      entityType: "InvoiceLine",
      entityId: "CLK2026000019402:2",
      severity: "MINOR",
      title: "Fatura kalemi #2 için GTİP/CN kodu eksikliği",
      description:
        "Ereğli Yassı Çelik faturası CLK2026000019402 kalem #2 ('Soğuk Çekilmiş Alaşımlı Çelik Bağlantı Çubuğu', 15 ton) üzerinde GTİP kodu yer almamaktadır. İnsan onayı kuyruğunda sınıflandırma onayı beklenmektedir.",
      capaAction: "Satıcıdan ek GTİP beyanı alınması ve 7228/7318 kodunun doğrulanması.",
      status: "OPEN",
    },
  });

  await prisma.auditFinding.create({
    data: {
      tenantId: anadolu.id,
      engagementId: engagement.id,
      authorId: userAuditorAnadolu.id,
      entityType: "FacilityActivity",
      entityId: gebzeFacility.id,
      severity: "OBSERVATION",
      title: "YEK-G yenilenebilir enerji sertifikası seri no mutabakatı",
      description:
        "4.200 MWh YEK-G sertifikasının EPİAŞ itfa kayıtları ile mutabakatı tamamlandı; CBAM dolaylı emisyon hesabında muhafazakâr olarak şebeke ortalaması (0.44 tCO2/MWh) kullanıldı.",
      managementResponse: "Kabul edildi; TSRS 2 piyasa bazlı dipnotta ayrıca raporlanacaktır.",
      status: "CLOSED",
      closedAt: nextTime(),
    },
  });

  await appendAuditLog(prisma, {
    tenantId: anadolu.id,
    actorId: userAuditorAnadolu.id,
    actorMode: "ASSURANCE_AUDIT_MODE",
    action: "ASSURANCE.FINDING_OPENED",
    entityType: "AuditFinding",
    entityId: finding1.id,
    createdAt: nextTime(),
    payload: {
      engagementCode: engagement.code,
      severity: finding1.severity,
      title: finding1.title,
    },
  });

  // =========================================================================
  // 8. DEMO ŞİRKET 2 — EGE TEKSTİL İHRACAT A.Ş.
  // =========================================================================
  const denizliFacility = await prisma.facility.create({
    data: {
      tenantId: ege.id,
      name: "Denizli OSB Dokuma, Boyahane ve Konfeksiyon Tesisi",
      unLocode: "TRDNZ",
      address: "Denizli OSB 2. Kısım Atatürk Cad. No:42",
      city: "Denizli",
      country: "TR",
      maskOnPublicDpp: false,
      inTrEts: false,
    },
  });

  const egeActivity = {
    electricityMwh: 6400,
    naturalGasSm3: 820_000,
    dieselLitre: 28_000,
    processTco2: 0,
  };

  await prisma.facilityActivity.create({
    data: {
      facilityId: denizliFacility.id,
      periodYear: 2026,
      ...egeActivity,
      renewableMwh: 2100,
      source: "SEED",
    },
  });

  const egeEmissions = computeFacilityEmissions(egeActivity, DEFAULT_FACTORS);

  const egeSup = await prisma.supplier.create({
    data: {
      tenantId: ege.id,
      legalName: "Çukurova Organik İplik ve Geri Dönüşüm A.Ş.",
      vkn: "7120394856",
      country: "TR",
      contactName: "Elif Yılmaz",
      materialName: "Geri Dönüştürülmüş Pamuk İpliği (GRS)",
      cnCode: "52051200",
    },
  });

  const egeDenim = await prisma.product.create({
    data: {
      tenantId: ege.id,
      facilityId: denizliFacility.id,
      sku: "ET-DNM-6203",
      nameTr: "Organik & Geri Dönüştürülmüş Pamuklu Denim Pantolon",
      nameEn: "Organic & Recycled Cotton Denim Trousers",
      cnCode: "62034231",
      gtin: "08690002000010",
      sector: "TEXTILE",
      annualProductionT: 420,
      annualEuExportT: 390,
      allocationShare: 1.0,
      recycledContentPct: 38,
      composition: [
        { material: "Organik Pamuk", materialEn: "Organic Cotton", pct: 60 },
        { material: "Geri Dönüştürülmüş Pamuk", materialEn: "Recycled Cotton", pct: 38 },
        { material: "Elastan", materialEn: "Elastane", pct: 2 },
      ],
      circularityInfo: {
        recyclabilityPct: 88,
        repairabilityScore: "A",
        dismantlingNoteTr: "30°C yıkama; metal düğmeler mekanik olarak ayrıştırılabilir.",
        dismantlingNoteEn: "Wash at 30°C; metal rivets mechanically detachable for fiber recycling.",
      },
      bom: {
        create: [
          {
            supplierId: egeSup.id,
            name: "GRS Sertifikalı Pamuk İpliği",
            cnCode: "52051200",
            tonnesPerTonneProduct: 1.08,
            seeTco2PerT: 2.15,
            seeSource: "SUPPLIER_VERIFIED",
          },
        ],
      },
    },
    include: { bom: true },
  });

  const egeSee = computeProductSee(egeEmissions, {
    allocationShare: 1.0,
    productionTonnes: egeDenim.annualProductionT,
    precursors: egeDenim.bom.map((b) => ({
      name: b.name,
      tonnesPerTonneProduct: b.tonnesPerTonneProduct,
      seeTco2PerT: b.seeTco2PerT,
    })),
  });

  const egeRun = await prisma.calculationRun.create({
    data: {
      tenantId: ege.id,
      kind: "TSRS2_SUMMARY",
      productId: egeDenim.id,
      facilityId: denizliFacility.id,
      periodYear: 2026,
      engineVersion: ENGINE_VERSION,
      factorVersion: DEFAULT_FACTORS.version,
      inputs: egeActivity,
      outputs: { egeEmissions, egeSee } as unknown as Prisma.InputJsonValue,
      inputHash: payloadHash(egeActivity),
      outputHash: payloadHash({ egeEmissions, egeSee }),
      createdBy: userCorpEge.id,
    },
  });

  await appendAuditLog(prisma, {
    tenantId: ege.id,
    actorId: userCorpEge.id,
    actorMode: "CORPORATE_MODE",
    action: "CALCULATION.TSRS2_SUMMARY",
    entityType: "CalculationRun",
    entityId: egeRun.id,
    createdAt: nextTime(),
    payload: {
      facilityId: denizliFacility.id,
      directTco2: egeEmissions.directTco2,
      indirectTco2: egeEmissions.indirectTco2,
      denimSeeTco2PerT: egeSee.totalSeeTco2PerT,
    },
  });

  const egeDppPath = "/dpp/01/08690002000010/10/BATCH-DNM-2604";
  const egeDppHash = sha256Hex(
    canonicalJson({
      gtin: egeDenim.gtin,
      batchNo: "BATCH-DNM-2604",
      cnCode: egeDenim.cnCode,
      embeddedTco2PerT: egeSee.totalSeeTco2PerT,
      recycledContentPct: 38,
      carbonVerified: true,
    }),
  );

  const egeDpp = await prisma.digitalProductPassport.create({
    data: {
      tenantId: ege.id,
      productId: egeDenim.id,
      calculationRunId: egeRun.id,
      gtin: egeDenim.gtin!,
      batchNo: "BATCH-DNM-2604",
      digitalLinkPath: egeDppPath,
      status: "PUBLISHED",
      productionDate: new Date("2026-04-02"),
      embeddedTco2PerT: egeSee.totalSeeTco2PerT,
      carbonVerified: true,
      recycledContentPct: 38,
      composition: egeDenim.composition ?? undefined,
      payloadHash: egeDppHash,
      publishedAt: nextTime(),
    },
  });

  await appendAuditLog(prisma, {
    tenantId: ege.id,
    actorId: userCorpEge.id,
    actorMode: "CORPORATE_MODE",
    action: "DPP.PUBLISHED",
    entityType: "DigitalProductPassport",
    entityId: egeDpp.id,
    createdAt: nextTime(),
    payload: { digitalLinkPath: egeDppPath, payloadHash: egeDppHash },
  });

  console.log("✔ Seed tamamlandı:");
  console.log("  - Anadolu Metal & Otomotiv A.Ş. (2 ürün, 2 DPP, 2 UBL-TR XML, 1 Mod B engagement)");
  console.log("  - Ege Tekstil İhracat A.Ş. (1 ürün, 1 Tekstil DPP, TSRS 2 verisi)");
  console.log(`  - Demo Zero-Login Tedarikçi Linki: /supplier-upload/${demoRawToken}`);
}

main()
  .catch((e) => {
    console.error("Seed hatası:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
