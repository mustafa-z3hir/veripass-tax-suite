"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  FileUp,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";

interface PortalInfo {
  requestedCn: string | null;
  message: string | null;
  expiresAt: string;
  buyer: { legalName: string; city: string; vkn: string };
  supplier: { legalName: string; vkn: string | null; materialName: string | null; cnCode: string | null };
  previousSubmissions: Array<{
    id: string;
    cnCode: string | null;
    declaredSeeTco2PerT: number;
    tradeSecretShield: boolean;
    status: string;
    createdAt: string;
  }>;
}

export default function SupplierUploadPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [info, setInfo] = useState<PortalInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cnCode, setCnCode] = useState("72083900");
  const [declaredSee, setDeclaredSee] = useState("1.18");
  const [tradeSecretShield, setTradeSecretShield] = useState(true);
  const [unitPriceEur, setUnitPriceEur] = useState("695");
  const [rawRecipeNote, setRawRecipeNote] = useState("%34 hurda + %66 sıvı ham demir");
  const [certName, setCertName] = useState("");
  const [note, setNote] = useState("EN 10204 3.1 malzeme sertifikası ile doğrulandı.");
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);

  useEffect(() => {
    fetch(`/api/supplier/upload/${token}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Link geçersiz");
        setInfo(j);
        if (j.requestedCn) setCnCode(j.requestedCn);
      })
      .catch((e) => setError((e as Error).message));
  }, [token]);

  const simulateAiExtract = () => {
    setCertName("EN_10204_3_1_Sertifika_2026.pdf");
    setCnCode(info?.requestedCn ?? "72083900");
    setDeclaredSee("1.14");
    setNote("AI Alan Çıkarımı (Simüle, Güven: %94): 3.1 sertifika no ER-2026-9102 doğrulandı.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/supplier/upload/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cnCode,
          declaredSeeTco2PerT: Number(declaredSee),
          tradeSecretShield,
          verificationNote: note,
          certificateFileName: certName || undefined,
          confidentialDetails: {
            unitPriceEur: Number(unitPriceEur) || undefined,
            rawRecipeNote: rawRecipeNote || undefined,
          },
        }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || "Gönderim başarısız");
      setSubmittedOk(true);
      const refresh = await fetch(`/api/supplier/upload/${token}`).then((r) => r.json());
      setInfo(refresh);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Platforma Dön
            </Link>
            <div>
              <p className="text-sm font-bold text-slate-900">
                VERIPASS • Zero-Login Tedarikçi Portalı
              </p>
              <p className="text-[11px] text-slate-500">
                Giriş gerektirmez • Ticari Sır Kalkanı korumalı
              </p>
            </div>
          </div>
          <Badge variant="success">
            <Lock className="h-3 w-3" />
            TLS + SHA-256
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-6">
        {error && (
          <Card className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{error}</Card>
        )}

        {info && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-medium text-indigo-600">ALICI TALEP SAHİBİ</p>
                  <h1 className="text-lg font-bold text-slate-900">{info.buyer.legalName}</h1>
                  <p className="text-xs text-slate-500">
                    {info.buyer.city} • VKN: {info.buyer.vkn}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500">TEDARİKÇİ</p>
                  <p className="text-sm font-semibold text-slate-900">{info.supplier.legalName}</p>
                  <p className="text-xs text-slate-500">{info.supplier.materialName}</p>
                </div>
              </div>
              {info.message && (
                <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                  {info.message}
                </div>
              )}
            </Card>

            {submittedOk && (
              <Card className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Emisyon beyanınız SHA-256 denetim izine kaydedildi!
                </div>
                <p className="mt-1 text-xs">
                  {tradeSecretShield
                    ? "Ticari Sır Kalkanı aktif olduğu için birim fiyat ve ham reçete bilgileri alıcı paneline GÖNDERİLMEDİ; yalnızca onaylı tCO2e/ton katsayısı paylaşıldı."
                    : "Beyanınız alıcı onayına iletildi."}
                </p>
              </Card>
            )}

            <Card className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  Malzeme Sertifikası (3.1) & Gömülü Emisyon Beyanı
                </h2>
                <Button type="button" variant="outline" size="sm" onClick={simulateAiExtract}>
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                  3.1 PDF Yükle & AI Alan Çıkar (Simüle)
                </Button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {certName && (
                  <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                    <FileUp className="h-4 w-4" />
                    Yüklenen Belge: <span className="font-mono font-semibold">{certName}</span>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      GTİP / AB CN Kodu
                    </label>
                    <input
                      value={cnCode}
                      onChange={(e) => setCnCode(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Spesifik Gömülü Emisyon (tCO2e / ton)
                    </label>
                    <input
                      type="number"
                      step="0.001"
                      value={declaredSee}
                      onChange={(e) => setDeclaredSee(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      required
                    />
                  </div>
                </div>

                {/* Ticari Sır Kalkanı */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4">
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={tradeSecretShield}
                      onChange={(e) => setTradeSecretShield(e.target.checked)}
                      className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    <div>
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <ShieldCheck className="h-4 w-4 text-amber-700" />
                        Ticari Sır Kalkanı (Trade Secret Shield)
                      </span>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Ham reçete ve fiyat detaylarını gizle, alıcıya sadece doğrulanmış{" "}
                        <strong>tCO2e/ton</strong> katsayısını gönder.
                      </p>
                    </div>
                  </label>

                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Birim Satış Fiyatı (EUR/t — Gizli)
                      </label>
                      <input
                        value={unitPriceEur}
                        onChange={(e) => setUnitPriceEur(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600">
                        Ham Reçete / Alaşım Notu (Gizli)
                      </label>
                      <input
                        value={rawRecipeNote}
                        onChange={(e) => setRawRecipeNote(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Doğrulama / Sertifika Notu
                  </label>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <Button type="submit" disabled={submitting} className="w-full">
                  {submitting ? "Kaydediliyor..." : "Beyanı Gönder & Hash Zincirine Yaz"}
                </Button>
              </form>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
