import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VERIPASS ComplyOS — CBAM, TR-ETS, TSRS & ESPR DPP Platform",
  description:
    "Bir Kez Veri Topla, Tüm Mevzuatlara Uyum Sağla — AB CBAM + TR-ETS Madde 9, KGK TSRS 1-2, AB ESPR Dijital Ürün Pasaportu ve KGK GDS 3000 Güvence Denetimi.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
