"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OcrStatusFilter, ValidationStatusFilter } from "./reviewsSearchParams";
import {
  CheckCircle2,
  XCircle,
  AlertCircle,
  Activity,
  Copy,
  Clock,
  Layers,
} from "lucide-react";

export interface ReviewsKpiData {
  total: number;
  approved: number;
  rejected: number;
  pending: number;
  needsReview?: number;
  activeOcr: number;
  duplicates: number;
}

interface ReviewsKpiRibbonProps {
  kpi?: ReviewsKpiData;
  isLoading?: boolean;
  selectedValidationStatus?: ValidationStatusFilter;
  selectedOcrStatus?: OcrStatusFilter;
  selectedDuplicateOnly?: boolean;
  onSelectQuickFilter: (filter: {
    validationStatus?: ValidationStatusFilter;
    ocrStatus?: OcrStatusFilter;
    isDuplicate?: boolean;
  }) => void;
}

interface Tone {
  glyph: string;
  activeSurface: string;
  activeCount: string;
  bar: string;
}

const TONES = {
  neutral: {
    glyph: "text-[#475569]",
    activeSurface: "bg-[#f1f5f9] ring-[#cbd5e1]",
    activeCount: "text-[#0f172a]",
    bar: "",
  },
  approved: {
    glyph: "text-[#16a34a]",
    activeSurface: "bg-[#f0fdf4] ring-[#86efac]",
    activeCount: "text-[#15803d]",
    bar: "bg-[#16a34a]",
  },
  needsReview: {
    glyph: "text-[#ca8a04]",
    activeSurface: "bg-[#fefce8] ring-[#fde047]",
    activeCount: "text-[#854d0e]",
    bar: "bg-[#eab308]",
  },
  pending: {
    glyph: "text-[#64748b]",
    activeSurface: "bg-[#f1f5f9] ring-[#cbd5e1]",
    activeCount: "text-[#334155]",
    bar: "bg-[#94a3b8]",
  },
  rejected: {
    glyph: "text-[#dc2626]",
    activeSurface: "bg-[#fef2f2] ring-[#fca5a5]",
    activeCount: "text-[#b91c1c]",
    bar: "bg-[#dc2626]",
  },
  flag: {
    glyph: "text-[#006877]",
    activeSurface: "bg-[#ecfeff] ring-[#00a2b9]",
    activeCount: "text-[#004e5a]",
    bar: "",
  },
} satisfies Record<string, Tone>;

interface MetricOption {
  id: string;
  label: string;
  count: number;
  icon: LucideIcon;
  tone: Tone;
  isActive: boolean;
  onClick: () => void;
  className?: string;
}

function MetricButton({
  option,
  isLoading,
}: {
  option: MetricOption;
  isLoading: boolean;
}) {
  const Icon = option.icon;
  return (
    <button
      type="button"
      onClick={option.onClick}
      aria-pressed={option.isActive}
      className={cn(
        "flex min-h-[64px] min-w-0 flex-col justify-center gap-1 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 cursor-pointer focus-utility-ring",
        option.isActive
          ? cn("ring-1 ring-inset", option.tone.activeSurface)
          : "hover:bg-[#f8fafc]",
        option.className
      )}
    >
      {isLoading ? (
        <span className="block h-6 w-12 rounded-md bg-[#f1f5f9] animate-pulse" />
      ) : (
        <span
          className={cn(
            "text-xl font-semibold leading-6 tabular-nums",
            option.isActive ? option.tone.activeCount : "text-[#0f172a]"
          )}
        >
          {option.count.toLocaleString("id-ID")}
        </span>
      )}
      <span className="flex items-start gap-1.5 text-xs font-medium leading-4 text-[#475569]">
        <Icon
          aria-hidden="true"
          className={cn("mt-px h-3.5 w-3.5 shrink-0", option.tone.glyph)}
        />
        <span className="min-w-0">{option.label}</span>
      </span>
    </button>
  );
}

export function ReviewsKpiRibbon({
  kpi,
  isLoading = false,
  selectedValidationStatus,
  selectedOcrStatus,
  selectedDuplicateOnly,
  onSelectQuickFilter,
}: ReviewsKpiRibbonProps) {
  const approved = kpi?.approved ?? 0;
  const rejected = kpi?.rejected ?? 0;
  const pending = kpi?.pending ?? 0;
  const needsReview = kpi?.needsReview ?? 0;
  // The server counts each status with the active status filter overridden,
  // so this sum stays stable while kpi.total shrinks to the selected status.
  const statusTotal = approved + rejected + pending + needsReview;

  const toggleStatus = (status: Exclude<ValidationStatusFilter, "ALL">) =>
    onSelectQuickFilter({
      validationStatus: selectedValidationStatus === status ? "ALL" : status,
    });

  const statusOptions: MetricOption[] = [
    {
      id: "all",
      label: "Semua Ulasan",
      count: statusTotal,
      icon: Layers,
      tone: TONES.neutral,
      isActive: !selectedValidationStatus || selectedValidationStatus === "ALL",
      onClick: () => onSelectQuickFilter({ validationStatus: "ALL" }),
      className: "col-span-2 @2xl:col-span-1",
    },
    {
      id: "needsReview",
      label: "Perlu Triase",
      count: needsReview,
      icon: AlertCircle,
      tone: TONES.needsReview,
      isActive: selectedValidationStatus === "NEEDS_REVIEW",
      onClick: () => toggleStatus("NEEDS_REVIEW"),
    },
    {
      id: "pending",
      label: "Menunggu Verifikasi",
      count: pending,
      icon: Clock,
      tone: TONES.pending,
      isActive: selectedValidationStatus === "PENDING",
      onClick: () => toggleStatus("PENDING"),
    },
    {
      id: "approved",
      label: "Lolos Validasi",
      count: approved,
      icon: CheckCircle2,
      tone: TONES.approved,
      isActive: selectedValidationStatus === "APPROVED",
      onClick: () => toggleStatus("APPROVED"),
    },
    {
      id: "rejected",
      label: "Ditolak / Batal",
      count: rejected,
      icon: XCircle,
      tone: TONES.rejected,
      isActive: selectedValidationStatus === "REJECTED",
      onClick: () => toggleStatus("REJECTED"),
    },
  ];

  const flagOptions: MetricOption[] = [
    {
      id: "activeOcr",
      label: "Antrean OCR",
      count: kpi?.activeOcr ?? 0,
      icon: Activity,
      tone: TONES.flag,
      isActive: selectedOcrStatus === "PROCESSING",
      onClick: () =>
        onSelectQuickFilter({
          ocrStatus: selectedOcrStatus === "PROCESSING" ? "ALL" : "PROCESSING",
        }),
    },
    {
      id: "duplicates",
      label: "Terindikasi Duplikat",
      count: kpi?.duplicates ?? 0,
      icon: Copy,
      tone: TONES.flag,
      isActive: !!selectedDuplicateOnly,
      onClick: () => onSelectQuickFilter({ isDuplicate: !selectedDuplicateOnly }),
    },
  ];

  const barSegments = statusOptions.filter(
    (option) => option.id !== "all" && option.count > 0
  );
  const barSummary = barSegments
    .map(
      (option) =>
        `${option.label} ${Math.round((option.count / statusTotal) * 100)}%`
    )
    .join(", ");

  return (
    <section aria-label="Ringkasan ulasan" className="@container">
      <div className="grid gap-3 @5xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-2">
          <h2 className="px-3 pt-1 pb-2 text-xs font-medium text-[#64748b]">
            Status validasi
          </h2>
          <div
            role="group"
            aria-label="Saring berdasarkan status validasi"
            className="grid grid-cols-2 gap-1 @2xl:grid-cols-5"
          >
            {statusOptions.map((option) => (
              <MetricButton key={option.id} option={option} isLoading={isLoading} />
            ))}
          </div>

          {!isLoading && statusTotal > 0 && (
            <div
              role="img"
              aria-label={`Sebaran status: ${barSummary}`}
              className="mx-3 mt-2 mb-1 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-[#f1f5f9]"
            >
              {barSegments.map((option) => (
                <span
                  key={option.id}
                  className={cn("h-full", option.tone.bar)}
                  style={{ width: `${(option.count / statusTotal) * 100}%` }}
                />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#e2e8f0] bg-white p-2">
          <h2 className="px-3 pt-1 pb-2 text-xs font-medium text-[#64748b]">
            Pemrosesan
          </h2>
          <div
            role="group"
            aria-label="Saring berdasarkan penanda pemrosesan"
            className="grid grid-cols-2 gap-1"
          >
            {flagOptions.map((option) => (
              <MetricButton key={option.id} option={option} isLoading={isLoading} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
