import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";

const ALLOWED_SAMPLES = new Set([
  "elektrik_faturasi_ubl.xml",
  "celik_hammadde_ubl.xml",
]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ name: string }> },
) {
  const { name } = await context.params;
  if (!ALLOWED_SAMPLES.has(name)) {
    return NextResponse.json({ error: "Örnek dosya bulunamadı" }, { status: 404 });
  }
  const content = readFileSync(join(process.cwd(), "samples", name), "utf8");
  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
