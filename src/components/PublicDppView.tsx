"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Factory,
  Globe,
  Leaf,
  Recycle,
  ShieldCheck,
  UserCheck,
  Wrench,
  Landmark,
} from "lucide-react";
import { Badge, Card } from "@/components/ui/primitives";

export interface PublicDppData {
  id: string;
  gtin: string;
  batchNo: string;
  digitalLinkPath: string;
  status: string;
  productNameTr: string;
  productNameEn: string;
  sku: string;
  cnCode: string;
  sector: string;
  manufacturerName: string;
  manufacturerVkn: string;
  manufacturerCountry: string;
  facilityName: string;
  facilityCity: string;
  facilityUnLocode: string | null;
  facilityMasked: boolean;
  embeddedTco2PerT: number | null;
  carbonVerified: boolean;
  recycledContentPct: number | null;
  composition: Array<{ material: string; materialEn?: string; pct: number }>;
  circularityInfo: {
    recyclabilityPct?: number;
    repairabilityScore?: string;
    dismantlingNoteTr?: string;
    dismantlingNoteEn?: string;
  } | null;
  productionDate: string | null;
  publishedAt: string | null;
  payloadHash: string | null;
  qrSvg: string;
}

type RoleTab = "consumer" | "recycler" | "customs";

export function PublicDppView({ data }: { data: PublicDppData }) {
  const [lang, setLang] = useState<"tr" | "en">("tr");
  const [role, setRole] = useState<RoleTab>("consumer");

  const t =
    lang === "tr"
      ? {
          header: "AB ESPR Dijital Ürün Pasaportu",
          standard: "CEN-CENELEC EN 182xx • GS1 Digital Link",
          verified: "Bağımsız Doğrulanmış (GDS 3000)",
          unverified: "Beyan Edilen Değer",
          back: "Platforma Dön",
          jsonld: "JSON-LD İndir",
          roles: {
            consumer: "Tüketici / Alıcı",
            recycler: "Geri Dönüşüm & Tamir",
            customs: "Gümrük & Gözetim Otoritesi",
          },
          carbon: "Gömülü Karbon Ayak İzi",
          recycled: "Geri Dönüştürülmüş İçerik",
          composition: "Malzeme Kompozisyonu",
          facility: "Üretim Tesisi",
          masked: "Ticari sır politikası gereği maskelenmiştir (Otorite sekmesinde açık)",
          crypto: "Kriptografik Doğrulama Hash (SHA-256)",
          batch: "Parti / Lot No",
          cn: "GTİP / AB CN Kodu",
          repairScore: "Tamir Edilebilirlik Skoru",
          recyclability: "Geri Dönüştürülebilirlik",
          dismantling: "Demontaj & Geri Kazanım Talimatı",
          customsDecl: "AB CBAM & ESPR Gümrük Beyan Özeti",
        }
      : {
          header: "EU ESPR Digital Product Passport",
          standard: "CEN-CENELEC EN 182xx • GS1 Digital Link",
          verified: "Independently Verified (ISAE 3000)",
          unverified: "Declared Value",
          back: "Back to Platform",
          jsonld: "Download JSON-LD",
          roles: {
            consumer: "Consumer / Buyer",
            recycler: "Recycler & Repairer",
            customs: "Customs & Market Surveillance",
          },
          carbon: "Embedded Carbon Footprint",
          recycled: "Recycled Content",
          composition: "Material Composition",
          facility: "Manufacturing Facility",
          masked: "Masked by trade secret policy (visible in Customs tab)",
          crypto: "Cryptographic Proof Hash (SHA-256)",
          batch: "Batch / Lot No",
          cn: "HS / EU CN Code",
          repairScore: "Repairability Score",
          recyclability: "Recyclability Rate",
          dismantling: "Disassembly & Recovery Instructions",
          customsDecl: "EU CBAM & ESPR Customs Summary",
        };

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Mobil uyumlu üst bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.back}
            </Link>
            <span className="text-xs font-semibold text-indigo-700">VERIPASS</span>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={`/api${data.digitalLinkPath}?format=jsonld`}
              download={`dpp_${data.gtin}_${data.batchNo}.jsonld`}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              {t.jsonld}
            </a>
            <button
              onClick={() => setLang((l) => (l === "tr" ? "en" : "tr"))}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Globe className="h-3.5 w-3.5" />
              {lang.toUpperCase()}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-5">
        {/* Başlık Kartı */}
        <Card className="overflow-hidden border-indigo-100 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 p-5 text-white">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-medium tracking-wider text-indigo-300 uppercase">
                {t.header} • {t.standard}
              </p>
              <h1 className="text-xl font-bold leading-snug">
                {lang === "tr" ? data.productNameTr : data.productNameEn}
              </h1>
              <p className="text-xs text-slate-300">
                {data.manufacturerName} ({data.manufacturerCountry})
              </p>
              <div className="flex flex-wrap gap-2 pt-2">
                <Badge variant={data.carbonVerified ? "success" : "warning"}>
                  <CheckCircle2 className="h-3 w-3" />
                  {data.carbonVerified ? t.verified : t.unverified}
                </Badge>
                <Badge className="border-white/20 bg-white/10 text-white">
                  GTIN: {data.gtin}
                </Badge>
                <Badge className="border-white/20 bg-white/10 text-white">
                  {t.batch}: {data.batchNo}
                </Badge>
              </div>
            </div>
            <div
              className="hidden shrink-0 rounded-lg bg-white p-1.5 sm:block"
              dangerouslySetInnerHTML={{ __html: data.qrSvg }}
            />
          </div>
        </Card>

        {/* EN 18239 Rol Bazlı Görünüm Sekmeleri */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          <button
            onClick={() => setRole("consumer")}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition ${
              role === "consumer"
                ? "bg-indigo-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.roles.consumer}</span>
          </button>
          <button
            onClick={() => setRole("recycler")}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition ${
              role === "recycler"
                ? "bg-emerald-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Wrench className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.roles.recycler}</span>
          </button>
          <button
            onClick={() => setRole("customs")}
            className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition ${
              role === "customs"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Landmark className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{t.roles.customs}</span>
          </button>
        </div>

        {/* Rol 1: Tüketici / Alıcı */}
        {role === "consumer" && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Leaf className="h-4 w-4 text-emerald-600" />
                  {t.carbon}
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  {data.embeddedTco2PerT?.toFixed(3) ?? "—"}{" "}
                  <span className="text-xs font-normal text-slate-500">tCO2e / t</span>
                </p>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <Recycle className="h-4 w-4 text-indigo-600" />
                  {t.recycled}
                </div>
                <p className="mt-2 text-2xl font-bold text-slate-900">
                  %{data.recycledContentPct ?? 0}
                </p>
              </Card>
            </div>

            <Card className="p-4">
              <h2 className="text-sm font-semibold text-slate-900">{t.composition}</h2>
              <div className="mt-3 space-y-2.5">
                {data.composition.map((c, idx) => (
                  <div key={idx}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-slate-700">
                        {lang === "tr" ? c.material : (c.materialEn ?? c.material)}
                      </span>
                      <span className="font-semibold text-slate-900">%{c.pct}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${Math.min(100, c.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Factory className="h-4 w-4" />
                {t.facility}
              </div>
              <p className="mt-1 text-sm font-medium text-slate-900">
                {data.facilityMasked
                  ? t.masked
                  : `${data.facilityName} (${data.facilityCity}, ${data.facilityUnLocode ?? "TR"})`}
              </p>
            </Card>
          </>
        )}

        {/* Rol 2: Geri Dönüşüm & Tamir */}
        {role === "recycler" && (
          <Card className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-emerald-50 p-3">
                <p className="text-xs text-emerald-700">{t.recyclability}</p>
                <p className="mt-1 text-2xl font-bold text-emerald-900">
                  %{data.circularityInfo?.recyclabilityPct ?? 90}
                </p>
              </div>
              <div className="rounded-lg bg-indigo-50 p-3">
                <p className="text-xs text-indigo-700">{t.repairScore}</p>
                <p className="mt-1 text-2xl font-bold text-indigo-900">
                  {data.circularityInfo?.repairabilityScore ?? "A"}
                </p>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {t.dismantling}
              </h3>
              <p className="mt-1.5 text-sm text-slate-700">
                {lang === "tr"
                  ? data.circularityInfo?.dismantlingNoteTr
                  : data.circularityInfo?.dismantlingNoteEn}
              </p>
            </div>
          </Card>
        )}

        {/* Rol 3: Gümrük & Piyasa Gözetim Otoritesi */}
        {role === "customs" && (
          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-semibold text-slate-900">{t.customsDecl}</h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">{t.cn}</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">{data.cnCode}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">SKU</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">{data.sku}</dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">Manufacturer VKN</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                  {data.manufacturerVkn}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5">
                <dt className="text-slate-500">UN/LOCODE</dt>
                <dd className="mt-0.5 font-mono font-semibold text-slate-900">
                  {data.facilityUnLocode ?? "TR"}
                </dd>
              </div>
            </dl>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <p className="font-medium text-slate-700">{t.facility}:</p>
              <p className="mt-0.5 text-slate-900">
                {data.facilityName} — {data.facilityCity}
              </p>
            </div>
          </Card>
        )}

        {/* Kriptografik Doğrulama Alt Bilgisi */}
        <Card className="p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            {t.crypto}
          </div>
          <p className="mt-1.5 break-all rounded-md bg-slate-100 p-2 font-mono text-[11px] text-slate-700">
            {data.payloadHash ?? "PENDING"}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            GS1 Digital Link: <span className="font-mono">{data.digitalLinkPath}</span>
          </p>
        </Card>
      </main>
    </div>
  );
}
