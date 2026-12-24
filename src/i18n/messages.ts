export type Locale = "tr" | "en";

export const MESSAGES = {
  tr: {
    brand: "VERIPASS",
    subBrand: "ComplyOS • Birleşik Mevzuat & Güvence Platformu",
    modeA: "Kurumsal Yönetici (Mod A)",
    modeB: "Bağımsız Güvence Denetçisi (Mod B)",
    supplierLink: "Zero-Login Tedarikçi Linki",
    readOnlyBanner:
      "GDS 3000 / 3410 Bağımsızlık Modu (Mod B): Salt-okunur kanıt inceleme aktif. Kurumsal veriler değiştirilemez; yalnızca zincir doğrulama ve bulgu/CAPA eklenebilir.",
    nav: {
      overview: "CFO Kokpiti & TSRS 2",
      invoices: "e-Fatura XML & Onay",
      cbam: "CBAM + TR-ETS Simülatör",
      dpp: "Dijital Ürün Pasaportu",
      suppliers: "Tedarikçi Kopilotu",
      taxes: "Vergi & Gümrük Modülleri",
      assurance: "Güvence Odası (Mod B)",
    },
    kpi: {
      savings: "Yıllık AB Varsayılan Ceza Tasarrufu",
      savingsSub: "Gerçek doğrulanmış veri vs. AB default (+%20 ceza)",
      netCbam: "Net AB CBAM Yükümlülüğü",
      netCbamSub: "TR-ETS Madde 9 mahsubu sonrası",
      embedded: "Toplam Gömülü Emisyon",
      pendingReview: "İnsan Onayı Bekleyen Satır",
      publishedDpp: "Canlı QR DPP Pasaportu",
      openFindings: "Açık Denetim Bulgusu",
    },
    invoices: {
      title: "GİB e-Fatura / e-İrsaliye (UBL-TR) Veri Motoru",
      subtitle:
        "UBL-TR 1.2 XML dosyalarını sürükleyip bırakın; elektrik, doğalgaz ve CBAM hammaddeleri deterministik kurallarla sınıflandırılsın.",
      dropzone: "UBL-TR XML dosyasını buraya sürükleyin veya seçin",
      loadSampleElec: "Örnek Elektrik Faturası İndir",
      loadSampleSteel: "Örnek Çelik Faturası İndir",
      queueTitle: "İnsan Onayı Kuyruğu (Human-in-the-Loop)",
      approve: "Onayla",
      reject: "Reddet",
    },
    cbam: {
      title: "Deterministik CBAM (SKDM) + TR-ETS Madde 9 Simülatörü",
      subtitle:
        "AI/LLM kullanmaz — %100 versiyonlanmış TypeScript motoru. AB ETS ve TR-ETS parametrelerini değiştirerek net vergi/sertifika etkisini görün.",
      euEts: "AB ETS Fiyatı (EUR / tCO2e)",
      trEts: "TR-ETS Karbon Fiyatı (EUR / tCO2e)",
      trFree: "TR-ETS Ücretsiz Tahsisat Oranı (%)",
      year: "Beyan Yılı",
      recalculate: "Hesapla & Kaydet",
      exportXml: "AB CBAM XML İndir",
      exportJson: "AB CBAM JSON İndir",
      actualVsDefault: "Gerçek Veri vs. AB Varsayılan Ceza Değeri (EUR)",
    },
    dpp: {
      title: "AB ESPR Dijital Ürün Pasaportu (DPP) Motoru",
      subtitle:
        "CEN-CENELEC EN 182xx, GS1 Digital Link URI (/dpp/01/gtin/10/batch) ve W3C JSON-LD çıktısı.",
      openPublic: "Mobil Pasaportu Aç",
      downloadJsonLd: "JSON-LD İndir",
      publishNew: "Yeni Parti Pasaportu Yayınla",
    },
    suppliers: {
      title: "Zero-Login Tedarikçi Kopilotu & Ticari Sır Kalkanı",
      subtitle:
        "Tedarikçilere giriş gerektirmeyen güvenli link üretin; ham reçete ve fiyatlar alıcıya gizlenir.",
      createLink: "Güvenli Link Üret",
      shieldOn: "Ticari Sır Kalkanı Aktif (Fiyat/Reçete Gizli)",
    },
    assurance: {
      title: "KGK GDS 3000 / 3410 Bağımsız Güvence Denetimi Odası",
      subtitle:
        "SHA-256 hash zinciri bütünlüğünü doğrulayın, kaynak e-Faturaları inceleyin ve bulgu/CAPA kaydedin.",
      verifyBtn: "Zincir Bütünlüğünü Doğrula ✅",
      chainValid: "Zincir Bütünlüğü Doğrulandı",
      chainBroken: "Zincir Bütünlüğü Bozulmuş!",
      newFinding: "Yeni Denetim Bulgusu / CAPA Ekle",
    },
  },
  en: {
    brand: "VERIPASS",
    subBrand: "ComplyOS • Unified Compliance & Assurance Platform",
    modeA: "Corporate Admin (Mode A)",
    modeB: "Independent Assurance Auditor (Mode B)",
    supplierLink: "Zero-Login Supplier Link",
    readOnlyBanner:
      "GDS 3000 / ISAE 3000 Independence Mode (Mode B): Read-only evidence review active. Corporate data cannot be modified; only chain verification and audit findings/CAPA are permitted.",
    nav: {
      overview: "CFO Cockpit & TSRS 2",
      invoices: "e-Invoice XML & Queue",
      cbam: "CBAM + TR-ETS Simulator",
      dpp: "Digital Product Passport",
      suppliers: "Supplier Copilot",
      taxes: "Tax & Customs Modules",
      assurance: "Assurance Room (Mode B)",
    },
    kpi: {
      savings: "Annual EU Default Penalty Savings",
      savingsSub: "Verified actual data vs. EU default (+20% markup)",
      netCbam: "Net EU CBAM Liability",
      netCbamSub: "After TR-ETS Article 9 deduction",
      embedded: "Total Embedded Emissions",
      pendingReview: "Lines Pending Human Review",
      publishedDpp: "Live QR DPP Passports",
      openFindings: "Open Audit Findings",
    },
    invoices: {
      title: "GİB e-Invoice / e-Despatch (UBL-TR) Data Engine",
      subtitle:
        "Drag & drop UBL-TR 1.2 XML files; electricity, natural gas and CBAM raw materials are classified deterministically.",
      dropzone: "Drag & drop UBL-TR XML file here or click to browse",
      loadSampleElec: "Download Sample Electricity XML",
      loadSampleSteel: "Download Sample Steel XML",
      queueTitle: "Human-in-the-Loop Review Queue",
      approve: "Approve",
      reject: "Reject",
    },
    cbam: {
      title: "Deterministic CBAM + TR-ETS Article 9 Simulator",
      subtitle:
        "Zero AI/LLM — 100% versioned TypeScript engine. Adjust EU ETS and TR-ETS parameters to model net certificate liability.",
      euEts: "EU ETS Price (EUR / tCO2e)",
      trEts: "TR-ETS Carbon Price (EUR / tCO2e)",
      trFree: "TR-ETS Free Allocation Share (%)",
      year: "Reporting Year",
      recalculate: "Calculate & Persist",
      exportXml: "Export EU CBAM XML",
      exportJson: "Export EU CBAM JSON",
      actualVsDefault: "Actual Verified Data vs. EU Default Penalty (EUR)",
    },
    dpp: {
      title: "EU ESPR Digital Product Passport (DPP) Engine",
      subtitle:
        "CEN-CENELEC EN 182xx, GS1 Digital Link URI (/dpp/01/gtin/10/batch) and W3C JSON-LD output.",
      openPublic: "Open Mobile Passport",
      downloadJsonLd: "Download JSON-LD",
      publishNew: "Publish New Batch Passport",
    },
    suppliers: {
      title: "Zero-Login Supplier Copilot & Trade Secret Shield",
      subtitle:
        "Generate zero-login secure links for suppliers; raw recipes and pricing remain hidden from the buyer.",
      createLink: "Generate Secure Link",
      shieldOn: "Trade Secret Shield Active (Price/Recipe Hidden)",
    },
    assurance: {
      title: "GDS 3000 / ISAE 3000 Independent Assurance Room",
      subtitle:
        "Verify SHA-256 hash chain integrity, inspect source e-Invoices, and record findings/CAPA.",
      verifyBtn: "Verify Chain Integrity ✅",
      chainValid: "Hash Chain Integrity Verified",
      chainBroken: "Hash Chain Integrity Broken!",
      newFinding: "Add Audit Finding / CAPA",
    },
  },
} as const;
