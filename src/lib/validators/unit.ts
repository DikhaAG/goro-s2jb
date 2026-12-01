import { z } from "zod";
import { normalizeUnitCode, normalizeUnitName } from "@/lib/unitNames";

export type UnitLevel = "UP3" | "ULP";

// Every code in the reference workbook is the level prefix plus a short abbreviation (UP3_PLG, ULP_RIV).
function unitCodeSchema(level: UnitLevel) {
  return z
    .string()
    .transform(normalizeUnitCode)
    .pipe(
      z
        .string()
        .min(1, "Kode wajib diisi")
        // An empty field already says "wajib diisi"; the format hint only helps once something is typed.
        .refine(
          (code) => code === "" || new RegExp(`^${level}_[A-Z0-9]{2,10}$`).test(code),
          `Kode diawali ${level}_ lalu 2 sampai 10 huruf atau angka, contoh ${level === "UP3" ? "UP3_PLG" : "ULP_RIV"}`
        )
    );
}

function unitNameSchema(level: UnitLevel) {
  return z
    .string()
    .transform(normalizeUnitName)
    .pipe(
      z
        .string()
        .min(1, "Nama wajib diisi")
        .max(60, "Nama maksimal 60 karakter")
        .refine(
          (name) => name === "" || new RegExp(`^${level} [A-Z0-9]`).test(name),
          `Nama diawali "${level} ", contoh "${level === "UP3" ? "UP3 PALEMBANG" : "ULP RIVAI"}"`
        )
    );
}

export const up3InputSchema = z.object({
  code: unitCodeSchema("UP3"),
  name: unitNameSchema("UP3"),
});

export const ulpInputSchema = z.object({
  code: unitCodeSchema("ULP"),
  name: unitNameSchema("ULP"),
  up3Id: z.string().min(1, "Pilih UP3 induk"),
});

export type Up3FormValues = z.input<typeof up3InputSchema>;
export type UlpFormValues = z.input<typeof ulpInputSchema>;
