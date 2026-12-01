import { describe, it, expect } from "vitest";
import { intakeFormSchema, intakeReviewSchema, MAX_FILE_SIZE_BYTES } from "@/lib/validators/intake";

describe("Intake Form Validation Schema (src/lib/validators/intake.ts)", () => {
  const validPayload = {
    up3Id: "up3_plg_test",
    ulpId: "ulp_riv_test",
    playstoreReviewerName: "Ahmad Dani",
    appVersionId: "ver_5279_test",
    originalReviewerName: "Ahmad Dani",
    reviewerCategory: "Pelanggan",
    fieldNotes: "Rating bintang 5 mantap",
    evidenceImageBase64: "data:image/jpeg;base64," + Buffer.from("dummy-image-bytes").toString("base64"),
    evidenceFilename: "bukti_rating.jpg",
  };

  it("should pass validation for complete and valid field review input", () => {
    const result = intakeReviewSchema.safeParse(validPayload);
    expect(result.success).toBe(true);
  });

  it("should fail validation when required fields are missing", () => {
    const emptyPayload = {
      up3Id: "",
      ulpId: "",
      playstoreReviewerName: "",
      appVersionId: "",
      evidenceImageBase64: "",
    };

    const result = intakeFormSchema(true).safeParse(emptyPayload);
    expect(result.success).toBe(false);

    if (!result.success) {
      const fieldErrors = result.error.issues.map((i) => i.path[0]);
      expect(fieldErrors).toContain("up3Id");
      expect(fieldErrors).toContain("ulpId");
      expect(fieldErrors).toContain("playstoreReviewerName");
      expect(fieldErrors).toContain("appVersionId");
      expect(fieldErrors).toContain("evidenceImageBase64");
    }
  });

  it("lets a Petugas Lapangan submit without a unit: the server uses the one on their account", () => {
    const withoutUnit = { ...validPayload, up3Id: undefined, ulpId: undefined };

    expect(intakeReviewSchema.safeParse(withoutUnit).success).toBe(true);
    expect(intakeFormSchema(false).safeParse(withoutUnit).success).toBe(true);
    expect(intakeFormSchema(true).safeParse(withoutUnit).success).toBe(false);
  });

  it("drops a client entry date: the server stamps it when the entry arrives", () => {
    const result = intakeReviewSchema.safeParse({ ...validPayload, entryDate: "2030-01-01" });
    expect(result.success).toBe(true);
    expect(result.success && "entryDate" in result.data).toBe(false);
  });

  it("should reject disallowed file types (e.g. PDF or GIF)", () => {
    const pdfDataUrl = "data:application/pdf;base64," + Buffer.from("fake-pdf").toString("base64");
    const result = intakeReviewSchema.safeParse({
      ...validPayload,
      evidenceImageBase64: pdfDataUrl,
    });
    expect(result.success).toBe(false);
  });

  it("should reject image exceeding 5MB size limit", () => {
    // Generate base64 string larger than 5MB
    const largeBuffer = Buffer.alloc(MAX_FILE_SIZE_BYTES + 1024, "a");
    const largeBase64 = "data:image/jpeg;base64," + largeBuffer.toString("base64");

    const result = intakeReviewSchema.safeParse({
      ...validPayload,
      evidenceImageBase64: largeBase64,
    });
    expect(result.success).toBe(false);
  });
});
