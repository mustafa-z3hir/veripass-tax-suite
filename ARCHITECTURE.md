# ARCHITECTURE.md — VERIPASS Compliance Suite Mimari Anayasası

> Bu dosya, bu depoda çalışan **her insan ve yapay zeka ajanı** için bağlayıcı mimari kurallardır.
> Kod incelemesinde (code review) bu kurallardan herhangi birini ihlal eden değişiklik **reddedilir**.

## 1. Ürün Özeti

**VERIPASS Compliance Suite** — Kurumsal Uyum ve Denetim Platformu için multi-tenant B2B SaaS.
"Bir Kez Veri Topla, Tüm Mevzuatlara Uyum Sağla" prensibiyle:

| # | Modül | Mevzuat / Standart |
|---|-------|--------------------|
| 1 | CBAM gömülü emisyon & maliyet + TR-ETS Madde 9 mahsubu | (AB) 2023/956, Uygulama Tüzüğü 2023/1773, TR-ETS |
| 2 | Sürdürülebilirlik metrikleri | KGK TSRS 1-2 / IFRS S1-S2 |
| 3 | Dijital Ürün Pasaportu (DPP) | AB ESPR 2024/1781, CEN-CENELEC EN 182xx, GS1 Digital Link, W3C JSON-LD (UNTP) |
| 4 | Salt-okunur Güvence Denetimi Odası | KGK GDS 3000 / GDS 3410 (bağımsızlık) |

## 2. ASLA İHLAL EDİLMEYECEK KURALLAR

### Kural 1 — Yapay Zeka Sınırı (KRİTİK)
- AI/LLM **asla** emisyon, karbon maliyeti, vergi, tahsisat veya mahsup hesaplamaz.
- AI'ın tek görevi: yapılandırılmamış belgeden (PDF, sertifika) **alan çıkarımı** → `{ fields, confidence }` JSON.
- AI çıktısı her zaman `AiExtraction` tablosuna yazılır, `confidence < 0.80` ise **insan onayı kuyruğuna** düşer.
- Tüm hesaplamalar `src/lib/domain/**` altındaki **saf (pure), deterministik, versiyonlanmış** TypeScript fonksiyonlarındadır.
  - Rastgelelik, `Date.now()`, ağ çağrısı, DB erişimi **yasak** (girdiler parametre olarak verilir).
  - Her motorun `ENGINE_VERSION` sabiti vardır; her `CalculationRun` kaydı `engineVersion` + `factorVersion` + `inputHash` + `outputHash` saklar.
  - Her yeni formül / faktör değişikliği **Vitest birim testi** ile gelir. Faktör değişikliği = yeni `FACTOR_SET_VERSION`.
- `src/lib/domain/**` içinde `openai`, `anthropic`, `@google/genai` vb. import'u **yasaktır** (CI kontrolü: `tests/architecture.test.ts`).

### Kural 2 — Kriptografik Denetim İzi
- Sisteme giren her belge, her e-Fatura satırı, her hesaplama sonucu, her onay/ret ve her bulgu
  `AuditLog` tablosuna **yalnızca** `src/lib/audit/ledger.server.ts → appendAuditLog()` ile yazılır.
- Zincir **tenant bazlıdır**: `(tenantId, seq)` benzersizdir; çatallanma (fork) DB kısıtıyla engellenir.
- Hash formülü (değiştirilemez, versiyonlu `HASH_ALGO_VERSION = "v1"`):
  ```
  payloadHash = SHA256( canonicalJson(payload) )            // anahtarlar sıralı, deterministik
  hash        = SHA256( "v1|" + tenantId + "|" + seq + "|" + previousHash + "|" + payloadHash
                         + "|" + action + "|" + entityType + "|" + entityId + "|" + createdAtISO )
  previousHash(seq=1) = "0" * 64   (GENESIS)
  ```
- `AuditLog` satırları **asla UPDATE / DELETE edilmez**. Düzeltme = yeni olay (`*.CORRECTED`).

### Kural 3 — Çift Modlu Bağımsızlık (RBAC)
- `CORPORATE_MODE` (Mod A): veri girişi, hesaplama, CBAM XML & DPP üretimi, tedarikçi linki.
- `ASSURANCE_AUDIT_MODE` (Mod B): **salt-okunur** kanıt inceleme, örnekleme, çapraz fatura tutarlılık testi,
  zincir doğrulama, bulgu (CAPA) notu. Mod B kullanıcısı **hiçbir** kurumsal veriyi değiştiremez
  (GDS 3000 / IESBA bağımsızlık: denetçi kendi işini denetlemez).
- Aynı kişi aynı tenant için aynı dönemde hem Mod A hem Mod B yetkisine sahip olamaz (`Membership` kontrolü).
- Yetki kontrolü tek noktadan: `src/lib/rbac.ts → can(mode, permission)`. UI gizleme yeterli değildir; API'de zorunludur.

### Kural 4 — Çok Dilli (TR / EN)
- Arayüzde sabit metin yazılmaz; `src/i18n/messages/{tr,en}.json` sözlükleri kullanılır.
- DPP çıktıları ve JSON-LD her iki dilde alan etiketi taşır.

## 3. Teknoloji Yığını
- Next.js 15 (App Router, TS strict), Tailwind CSS v4, shadcn/ui desenleri, Lucide, Recharts
- PostgreSQL 16 (Docker) + Prisma 6 — SQLite fallback: `npm run sqlite:setup`
- Vitest — deterministik motorlar, UBL-TR parser, audit ledger, RBAC
- `qrcode` (GS1 Digital Link QR), `fast-xml-parser` (UBL-TR okuma + CBAM XML yazma), `zod` (girdi doğrulama)

## 4. Dizin Yapısı
```
prisma/            schema.prisma, seed.ts, sqlite/ (otomatik üretilir)
samples/           Örnek GİB UBL-TR XML dosyaları (seed ve demo yükleme için)
scripts/           Yardımcı betikler (SQLite şema üretici vb.)
src/app/           Next.js App Router (UI + /api rotaları)
src/lib/domain/    SAF deterministik motorlar: cbam.ts, factors.ts, ubl.ts (AI YASAK)
src/lib/audit/     ledger.ts (saf hash fonksiyonları) + ledger.server.ts (Prisma ile ekleme/doğrulama)
src/lib/dpp/       gs1.ts (GTIN / Digital Link), jsonld.ts
src/lib/rbac.ts    Mod A / Mod B yetki matrisi
src/lib/db.ts      Prisma singleton
tests/             Vitest birim testleri
```

## 5. Kodlama Standartları
- TypeScript `strict`; `any` yasak (gerekirse `unknown` + daraltma).
- Para birimi değerleri: hesaplamada `number`, gösterimde 2 hane; emisyon 4 hane yuvarlama (`round()` tek yardımcı).
- Tüm API girdileri `zod` ile doğrulanır. Her API rotası: auth → `can()` → zod → domain → `appendAuditLog()`.
- Faktör tabloları **DEMO/GÖSTERGE** niteliğindedir; canlıya geçmeden Sürdürülebilirlik ekibi resmi kaynaklarla doğrular.

## 6. Faz Planı
| Faz | Kapsam | Durum |
|-----|--------|-------|
| 1 | İskelet, Prisma şeması, Audit Ledger, Docker Postgres, Seed, örnek UBL-TR XML | ✅ |
| 2 | CBAM + TR-ETS Madde 9 motoru, UBL-TR parser, kapsamlı Vitest | ⏳ |
| 3 | API rotaları (ingestion, calculator, CBAM XML export, DPP resolver/JSON-LD, supplier, audit verify) | ⏳ |
| 4 | Kurumsal UI (CFO kokpiti, yükleme & onay kuyruğu, simülatör, tedarikçi, DPP, Mod B odası, TR/EN) | ⏳ |
| 5 | Uçtan uca doğrulama + README demo kılavuzu | ⏳ |

Her fazın sonunda: `npm run typecheck && npm test && npm run build` **yeşil** olmalıdır.
