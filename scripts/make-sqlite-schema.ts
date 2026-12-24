/**
 * SQLite fallback şema üretici.
 * prisma/schema.prisma (PostgreSQL, tek doğruluk kaynağı) → prisma/sqlite/schema.prisma
 *
 * Kullanım: npm run sqlite:setup   (Docker yoksa hızlı lokal demo)
 * Not: Üretilen istemci varsayılan konuma yazılır; Postgres'e dönmek için `npm run db:generate`.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = join(__dirname, "..");
const src = readFileSync(join(root, "prisma", "schema.prisma"), "utf8");

const out = src.replace(
  /datasource db \{[\s\S]*?\}/,
  `datasource db {\n  provider = "sqlite"\n  url      = "file:./dev.db"\n}`,
);

if (out === src) throw new Error("datasource bloğu bulunamadı");

const header =
  "// !!! OTOMATİK ÜRETİLMİŞTİR — DÜZENLEMEYİN. Kaynak: prisma/schema.prisma (scripts/make-sqlite-schema.ts)\n";
const target = join(root, "prisma", "sqlite", "schema.prisma");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, header + out, "utf8");
console.log(`✔ SQLite şeması üretildi: ${target}`);
