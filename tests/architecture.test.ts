import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const FORBIDDEN_AI_PACKAGES = [
  "openai",
  "@anthropic-ai/sdk",
  "@google/genai",
  "@google/generative-ai",
  "ai",
  "langchain",
];

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTsFiles(full));
    else if (entry.name.endsWith(".ts")) out.push(full);
  }
  return out;
}

describe("Mimari Anayasa (ARCHITECTURE.md Kural 1)", () => {
  it("src/lib/domain altında hiçbir AI/LLM paketi import edilemez", () => {
    const domainDir = join(__dirname, "..", "src", "lib", "domain");
    const files = collectTsFiles(domainDir);
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = readFileSync(file, "utf8");
      for (const pkg of FORBIDDEN_AI_PACKAGES) {
        const importPattern = new RegExp(`from\\s+["']${pkg}["']|require\\(["']${pkg}["']\\)`);
        expect(importPattern.test(content)).toBe(false);
      }
    }
  });
});
