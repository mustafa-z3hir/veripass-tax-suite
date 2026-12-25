# VERIPASS Compliance Suite

> **"Bir Kez Veri Topla, Tüm Mevzuatlara Uyum Sağla"** — Kurumsal Uyum ve Denetim Platformu için multi-tenant B2B RegTech & Güvence Platformu MVP'si.

## Kapsanan Mevzuat ve Standartlar

1. **AB SKDM (CBAM) + TR-ETS Madde 9 Mahsuplaşma Motoru** (`(AB) 2023/956`, `2023/1773`)
2. **KGK TSRS 1-2 / IFRS S1-S2** Sürdürülebilirlik & İklim Metrikleri
3. **AB ESPR Dijital Ürün Pasaportu (DPP)** (`CEN-CENELEC EN 182xx`, `GS1 Digital Link URI`, `W3C JSON-LD / UNTP`)
4. **KGK GDS 3000 / 3410 Bağımsız Güvence Denetimi Odası** (Mod A / Mod B ayrımı)

## Zorunlu Mimari Kurallar (`ARCHITECTURE.md`)

- **Yapay Zeka Sınırı:** AI/LLM **asla** emisyon, karbon maliyeti veya vergi hesaplamaz. Tüm hesaplamalar `src/lib/domain/` altındaki %100 deterministik, versiyonlanmış TypeScript servislerindedir ve Vitest ile test edilir (`tests/architecture.test.ts` ile CI kontrolü yapılır).
- **Kriptografik Denetim İzi:** Her belge, e-Fatura XML satırı, hesaplama sonucu, onay ve denetim bulgusu `AuditLog` tablosuna tenant bazlı SHA-256 hash zinciriyle (`previousHash` + `payloadHash`) yazılır.
- **Çift Modlu Bağımsızlık (RBAC):** `CORPORATE_MODE` (Mod A) ile `ASSURANCE_AUDIT_MODE` (Mod B) API seviyesinde ayrılmıştır (`src/lib/rbac.ts`).
- **TR / EN Çok Dilli Altyapı:** Tüm arayüz (`src/i18n/messages.ts`) ve DPP/JSON-LD çıktıları Türkçe ve İngilizce desteklidir.

---

## Hızlı Kurulum ve Çalıştırma

### Seçenek A: Docker PostgreSQL (Önerilen)

```bash
cp .env.example .env
npm install
npm run db:up        # PostgreSQL 16 (port 5433)
npm run db:push      # Prisma şemasını uygula
npm run db:seed      # Demo şirketler, faturalar, DPP ve AuditLog zinciri
npm run dev          # http://localhost:3000
```

### Seçenek B: Docker Olmadan Hızlı Lokal Demo (SQLite Fallback)

```bash
cp .env.example .env
npm install
npm run sqlite:setup # SQLite şeması üretir, DB'yi kurar ve seed çalıştırır
npm run dev          # http://localhost:3000
```

*(PostgreSQL'e geri dönmek için `npm run db:generate` çalıştırmanız yeterlidir.)*

---

## Demo Senaryoları (Uygulama Açıldığında Hazır)

- **Şirket 1:** **Anadolu Metal ve Otomotiv Sanayi A.Ş.** (Kocaeli / Gebze OSB, BIST, Demir-Çelik & Otomotiv Yan Sanayi — CN `72083900` & `73181590`, 3 tedarikçi, hazır CBAM + TR-ETS verisi, 2 canlı QR DPP pasaportu).
- **Şirket 2:** **Ege Tekstil İhracat A.Ş.** (Denizli, AB hazır giyim ihracatçısı — Tekstil DPP pasaportu + TSRS 2 verisi).
- **Üst Bar Demo Switcher:**
  - `Kurumsal Yönetici (Mod A)` ↔ `Bağımsız Güvence Denetçisi (Mod B)` (anında salt-okunur denetim odasına geçer)
  - `Zero-Login Tedarikçi Linki`: `/supplier-upload/demo-supplier-token-anadolu-2026` (Ticari Sır Kalkanı demo)
  - `TR / EN` dil değiştirici
- **Canlı Mobil QR DPP Sayfaları:**
  - `/dpp/01/08690001000011/10/LOT-2026-03A`
  - `/dpp/01/08690001000028/10/LOT-2026-04B`
  - `/dpp/01/08690002000010/10/BATCH-DNM-2604`
  - JSON-LD uç noktası: `GET /api/dpp/01/{gtin}/10/{batchNo}?format=jsonld` (veya `Accept: application/ld+json`)
- **Örnek GİB UBL-TR XML Dosyaları:**
  - `samples/elektrik_faturasi_ubl.xml`
  - `samples/celik_hammadde_ubl.xml` (GTİP eksik kalem #2 otomatik olarak İnsan Onayı kuyruğuna düşer)

## Doğrulama Komutları

```bash
npm run typecheck   # TypeScript strict kontrolü
npm test            # Vitest birim testleri (CBAM, UBL-TR, AuditLog, DPP, RBAC, Architecture)
npm run build       # Next.js production build
npm run verify      # Hepsi bir arada
```

## Brand & Trademark Notice
The source code is licensed under MIT, however the **VERIPASS** name, brand identity, and logos are proprietary to **Mustafa Işık** and may not be used in forks or derivative deployments without written permission.
