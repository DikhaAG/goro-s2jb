import { ReviewSource, Role, type PrismaClient } from "@prisma/client";
import { detectImageMimeFromBuffer } from "./evidenceAcquisition";
import { enqueueEvidenceVerification } from "./evidenceVerification";
import { isValidUnitPair } from "./unitHierarchy";
import { discardEvidenceImage, storeEvidenceImage, type EvidenceImageType } from "@/lib/storage";
import { ACCEPTED_IMAGE_TYPES, MAX_FILE_SIZE_BYTES } from "@/lib/validators/intake";
import { wibDateOf } from "@/lib/wibDate";

export interface IntakeOfficer {
  id: string;
  role: Role;
  up3Id?: string | null;
  ulpId?: string | null;
}

export interface EvidenceSubmission {
  /** Read only for roles without an assigned unit; a Petugas Lapangan always files under their own. */
  up3Id?: string;
  ulpId?: string;
  playstoreReviewerName: string;
  appVersionId: string;
  originalReviewerName?: string;
  reviewerCategory?: string;
  fieldNotes?: string;
  evidence: Buffer;
}

export type IntakeRejection =
  | { ok: false; reason: "quota-exceeded"; retryAfterSeconds: number }
  | { ok: false; reason: "invalid-file" }
  | { ok: false; reason: "invalid-unit-pair" }
  /** A Petugas Lapangan whose account has no UP3/ULP yet. */
  | { ok: false; reason: "officer-unit-missing" }
  /** Any other role sent no UP3/ULP. */
  | { ok: false; reason: "unit-required" }
  /** `cause` is for server logs only. It carries infrastructure detail that officers must not see. */
  | { ok: false; reason: "queue-unavailable"; cause: unknown };

export type IntakeResult = { ok: true; reviewId: string; evidencePath: string } | IntakeRejection;

export interface EvidenceIntakeDeps {
  prisma: Pick<PrismaClient, "ratingReview" | "uLP">;
  storageRoot: string;
  uploadQuota: { consume(officerId: string): Promise<{ allowed: boolean; retryAfterSeconds: number }> };
  enqueueVerification?: typeof enqueueEvidenceVerification;
  now?: () => Date;
}

/**
 * Pengumpulan Eviden: accepts or rejects an Eviden Ulasan submitted by a Petugas Lapangan.
 * The entry date is the moment the server receives the entry, never a date the client sends.
 */
type UnitChoice = { up3Id: string; ulpId: string };

/** The unit a review is filed under: the officer's own for Petugas Lapangan, never a client choice. */
function unitFor(
  officer: IntakeOfficer,
  input: EvidenceSubmission
): UnitChoice | { reason: "officer-unit-missing" | "unit-required" } {
  if (officer.role === Role.PETUGAS_LAPANGAN) {
    return officer.up3Id && officer.ulpId
      ? { up3Id: officer.up3Id, ulpId: officer.ulpId }
      : { reason: "officer-unit-missing" };
  }
  return input.up3Id && input.ulpId
    ? { up3Id: input.up3Id, ulpId: input.ulpId }
    : { reason: "unit-required" };
}

export function createEvidenceIntake(deps: EvidenceIntakeDeps) {
  const {
    prisma,
    storageRoot,
    uploadQuota,
    enqueueVerification = enqueueEvidenceVerification,
    now = () => new Date(),
  } = deps;

  /** The bytes decide the type. Client-declared MIME types and filenames are never trusted. */
  function detectEvidenceType(bytes: Buffer): EvidenceImageType | null {
    if (bytes.length === 0 || bytes.length > MAX_FILE_SIZE_BYTES) return null;
    const mime = detectImageMimeFromBuffer(bytes);
    return mime && ACCEPTED_IMAGE_TYPES.includes(mime) ? mime : null;
  }

  return {
    async submit(officer: IntakeOfficer, input: EvidenceSubmission): Promise<IntakeResult> {
      const quota = await uploadQuota.consume(officer.id);
      if (!quota.allowed) {
        return { ok: false, reason: "quota-exceeded", retryAfterSeconds: quota.retryAfterSeconds };
      }

      const mime = detectEvidenceType(input.evidence);
      if (!mime) return { ok: false, reason: "invalid-file" };

      const unit = unitFor(officer, input);
      if ("reason" in unit) return { ok: false, reason: unit.reason };
      if (!(await isValidUnitPair(prisma, unit.up3Id, unit.ulpId))) {
        return { ok: false, reason: "invalid-unit-pair" };
      }

      const receivedAt = now();
      const evidencePath = await storeEvidenceImage(storageRoot, input.evidence, mime, wibDateOf(receivedAt));

      let review: { id: string };
      try {
        review = await prisma.ratingReview.create({
          data: {
            timestamp: receivedAt,
            up3Id: unit.up3Id,
            ulpId: unit.ulpId,
            playstoreReviewerName: input.playstoreReviewerName,
            entryDate: receivedAt,
            evidenceImagePath: evidencePath,
            appVersionId: input.appVersionId,
            originalReviewerName: input.originalReviewerName || input.playstoreReviewerName,
            reviewerCategory: input.reviewerCategory || "Pelanggan",
            fieldNotes: input.fieldNotes || null,
            validationStatus: "PENDING",
            isDuplicate: false,
            source: ReviewSource.INTAKE,
            submittedById: officer.id,
            createdAt: receivedAt,
          },
        });
      } catch (err) {
        await discardEvidenceImage(storageRoot, evidencePath);
        throw err;
      }

      try {
        await enqueueVerification(
          {
            reviewId: review.id,
            evidenceImagePath: evidencePath,
            expectedReviewerName: input.playstoreReviewerName,
          },
          { priority: 1, markQueuedInDb: false, prismaClient: prisma, storageRoot }
        );
      } catch (cause) {
        await prisma.ratingReview.delete({ where: { id: review.id } }).catch(() => {});
        await discardEvidenceImage(storageRoot, evidencePath);
        return { ok: false, reason: "queue-unavailable", cause };
      }

      return { ok: true, reviewId: review.id, evidencePath };
    },
  };
}
