import QRCode from "qrcode";

/**
 * GS1 GTIN (8, 12, 13, 14 hane) kontrol hanesi doğrulaması (Mod 10).
 */
export function isValidGtin(gtin: string): boolean {
  if (!/^\d{8}$|^\d{12,14}$/.test(gtin)) return false;
  const digits = gtin.split("").map(Number);
  const check = digits[digits.length - 1];
  let sum = 0;
  for (let i = digits.length - 2, pos = 1; i >= 0; i--, pos++) {
    sum += digits[i] * (pos % 2 === 1 ? 3 : 1);
  }
  const expected = (10 - (sum % 10)) % 10;
  return check === expected;
}

export function buildDigitalLinkPath(gtin: string, batchNo: string): string {
  const cleanGtin = gtin.replace(/\D/g, "");
  const cleanBatch = encodeURIComponent(batchNo.trim());
  return `/dpp/01/${cleanGtin}/10/${cleanBatch}`;
}

export function buildDigitalLinkUrl(baseUrl: string, gtin: string, batchNo: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  return `${normalizedBase}${buildDigitalLinkPath(gtin, batchNo)}`;
}

export async function generateDppQrSvg(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 2,
    width: 240,
    errorCorrectionLevel: "M",
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}

export async function generateDppQrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    margin: 2,
    width: 320,
    errorCorrectionLevel: "M",
    color: { dark: "#0f172a", light: "#ffffff" },
  });
}
