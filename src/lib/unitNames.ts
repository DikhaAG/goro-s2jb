/** "ULP Telanai Pura", "TELANAIPURA" and "telanai-pura" all name the same ULP. */
export function ulpLookupKey(name: string): string {
  return name.trim().toUpperCase().replace(/^ULP\s+/, "").replace(/[^A-Z0-9]/g, "");
}

/** Same idea for UP3: "UP3 Lahat" and "lahat" name the same UP3. */
export function up3LookupKey(name: string): string {
  return name.trim().toUpperCase().replace(/^UP3\s+/, "").replace(/[^A-Z0-9]/g, "");
}

/** Master data stores unit names upper case with single spaces, the way the reference workbook writes them. */
export function normalizeUnitName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toUpperCase();
}

export function normalizeUnitCode(code: string): string {
  return code.trim().toUpperCase();
}

/** "6 ULP, 12 pengguna dan 340 ulasan", skipping zero counts; empty when nothing uses the unit. */
export function describeUnitUsage(parts: ReadonlyArray<readonly [number, string]>): string {
  const present = parts.filter(([count]) => count > 0).map(([count, label]) => `${count.toLocaleString("id-ID")} ${label}`);
  if (present.length <= 1) return present.join("");
  return `${present.slice(0, -1).join(", ")} dan ${present[present.length - 1]}`;
}
