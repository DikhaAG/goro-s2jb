"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createParser, parseAsString, parseAsStringLiteral, useQueryState } from "nuqs";
import { trpc } from "@/lib/trpc";
import { ReportTable } from "./ReportTable";
import { PerformanceChart } from "./PerformanceChart";
import { CumulativePacingChart } from "./CumulativePacingChart";
import { TargetCalendarModal } from "./TargetCalendarModal";
import { ReportMethodModal, type MethodExample } from "./ReportMethodModal";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertOctagon, AlertTriangle, CalendarDays, CalendarRange, CheckCircle2, ChevronDown, CircleHelp, FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { cn } from "@/lib/utils";
import { wibToday } from "@/lib/wibDate";
import type { AchievementStatus } from "@/lib/achievementMath";
import { describeTargetBreakdown, targetBreakdown, targetSourceLabel } from "@/lib/targetBreakdown";

const REPORT_TAB_IDS = ["MONTHLY", "DAILY", "CHARTS"] as const;
type ReportTab = (typeof REPORT_TAB_IDS)[number];

const REPORT_TABS: { id: ReportTab; label: string }[] = [
  { id: "MONTHLY", label: "Laporan Bulanan" },
  { id: "DAILY", label: "Laporan Harian" },
  { id: "CHARTS", label: "Grafik" },
];

/** A "YYYY-MM-DD" date in the URL; anything else falls back to today. */
const parseAsReportDate = createParser({
  parse: (value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null),
  serialize: (value: string) => value,
});

const timeFormatter = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" });

// Date keys parse as UTC midnight, so format them in UTC to keep the same calendar day.
const dayMonthYear = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const weekdayDayMonthYear = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const formatDateKey = (key: string, formatter = dayMonthYear) => formatter.format(new Date(`${key}T00:00:00Z`));
const formatNumber = (n: number) => n.toLocaleString("id-ID");

export function ReportsDashboard() {
  const utils = trpc.useUtils();
  const sessionQuery = trpc.auth.getSession.useQuery();
  const user = sessionQuery.data;
  const isAuthorized = user?.role === "MANAGER" || user?.role === "SUPER_ADMIN";

  // Posisi Tanggal: the one reporting date. Opening the page without one shows today, so the current month.
  const today = wibToday();
  const [selectedDate, setSelectedDate] = useQueryState("tanggal", parseAsReportDate.withDefault(today));
  const [selectedUp3Id, setSelectedUp3Id] = useQueryState("up3", parseAsString.withDefault(""));
  const [activeTab, setActiveTab] = useQueryState("tab", parseAsStringLiteral(REPORT_TAB_IDS).withDefault("MONTHLY"));
  // The server clamps a future date to today; clamp here too so every label matches the figures.
  const posisi = selectedDate > today ? today : selectedDate;
  const [year, month, day] = posisi.split("-").map(Number);

  const [isTargetCalendarOpen, setIsTargetCalendarOpen] = useState(false);
  const [isMethodOpen, setIsMethodOpen] = useState(false);

  const unitsQuery = trpc.master.getUnits.useQuery();
  const selectedUp3Name = unitsQuery.data?.find((u) => u.id === selectedUp3Id)?.name;
  const scopeLabel = selectedUp3Name ?? "Semua UP3";

  // The server bumps lastSyncTimestamp whenever reviews or the Kalender Target change.
  const syncStatusQuery = trpc.report.getSyncStatus.useQuery(undefined, {
    enabled: isAuthorized,
    refetchInterval: 3000,
  });
  const previousSyncTimestamp = useRef<string | null>(null);
  useEffect(() => {
    const current = syncStatusQuery.data?.lastSyncTimestamp;
    if (!current) return;
    const hasNewData = previousSyncTimestamp.current !== null && previousSyncTimestamp.current !== current;
    previousSyncTimestamp.current = current;
    if (hasNewData) utils.report.invalidate();
  }, [syncStatusQuery.data?.lastSyncTimestamp, utils]);

  const reportInput = { posisiTanggal: posisi, up3Id: selectedUp3Id || undefined };
  const needsMonthly = activeTab !== "DAILY" || isMethodOpen;
  const monthlyQuery = trpc.report.getMonthly.useQuery(reportInput, { enabled: isAuthorized && needsMonthly });
  const dailyQuery = trpc.report.getDaily.useQuery(reportInput, { enabled: isAuthorized && activeTab === "DAILY" });
  const pacingQuery = trpc.report.getPacing.useQuery(reportInput, { enabled: isAuthorized && activeTab === "CHARTS" });
  const calendarQuery = trpc.report.getTargetCalendar.useQuery({ year, month }, { enabled: isAuthorized });

  const lastRefreshedAt = Math.max(monthlyQuery.dataUpdatedAt, dailyQuery.dataUpdatedAt, pacingQuery.dataUpdatedAt);

  // Target Kumulatif per ULP, split into its 50s, 20s and Kalender Target days.
  const monthBreakdown = useMemo(
    () => (calendarQuery.data ? targetBreakdown(calendarQuery.data.slice(0, day)) : null),
    [calendarQuery.data, day]
  );
  const todayTarget = calendarQuery.data?.[day - 1];

  const methodExample = useMemo<MethodExample | null>(() => {
    if (!monthBreakdown) return null;
    const rows = monthlyQuery.data?.groups.flatMap((g) => g.ulps) ?? [];
    const row = rows.find((r) => r.cumulativeRealization > 0) ?? rows[0];
    return {
      posisiLabel: formatDateKey(posisi),
      breakdown: monthBreakdown,
      ulp: row
        ? {
            name: row.ulpName,
            realization: row.cumulativeRealization,
            target: row.cumulativeTarget,
            percentage: row.cumulativePercentage,
            status: row.status,
          }
        : null,
    };
  }, [monthBreakdown, monthlyQuery.data, posisi]);

  const openExport = (format: "excel" | "pdf", report?: "daily" | "monthly") => {
    const params = new URLSearchParams({ posisiTanggal: posisi });
    if (selectedUp3Id) params.set("up3Id", selectedUp3Id);
    if (report) params.set("report", report);
    window.open(`/api/export/${format}?${params}`, "_blank");
  };

  if (sessionQuery.isLoading) {
    return (
      <div className="flex-1 min-h-[400px] flex items-center justify-center" role="status" aria-label="Memuat sesi">
        <Loader2 className="w-8 h-8 animate-spin text-[#00a2b9]" aria-hidden />
      </div>
    );
  }

  if (user && !isAuthorized) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-[#fed7aa] rounded-2xl p-6 text-center space-y-4">
          <div className="bg-[#fff7ed] rounded-full w-14 h-14 mx-auto flex items-center justify-center text-[#b45309]">
            <AlertOctagon className="w-8 h-8" aria-hidden />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0f172a]">Akses ditolak</h2>
            <p className="text-xs text-[#64748b] mt-1">
              Laporan Capaian hanya untuk Manager dan Super Admin. Akun Anda terdaftar sebagai{" "}
              <span className="text-[#b45309] font-semibold">{user.role}</span>.
            </p>
          </div>
          <Link href={user.role === "PEGAWAI" ? "/reviews" : "/intake"}>
            <Button className="w-full text-xs mt-2 min-h-[44px] font-semibold rounded-xl">
              Kembali ke {user.role === "PEGAWAI" ? "Triase Ulasan" : "Entri Eviden"}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const isDaily = activeTab === "DAILY";
  const toolbarButton =
    "h-11 min-h-[44px] text-xs gap-2 bg-white border-[#cbd5e1] text-[#334155] hover:border-[#006877] hover:text-[#006877] font-medium rounded-xl cursor-pointer";

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-5">
      <header className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0f172a]">Laporan Capaian Entri Rating</h1>
          <p className="text-[13px] text-[#64748b] mt-1">
            Entri rating PLN Mobile yang disetujui, per ULP di UID S2JB. Diperbarui otomatis
            {lastRefreshedAt > 0 ? ` • terakhir ${timeFormatter.format(lastRefreshedAt)} WIB` : ""}.
          </p>
          <button
            type="button"
            onClick={() => setIsMethodOpen(true)}
            className="mt-2 -ml-1 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-1 text-[13px] font-semibold text-[#006877] hover:underline focus-utility-ring cursor-pointer"
          >
            <CircleHelp className="h-4 w-4" aria-hidden />
            Cara kerja perhitungan
          </button>
        </div>

        <div className="flex flex-wrap xl:flex-nowrap xl:shrink-0 items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setIsTargetCalendarOpen(true)} className={toolbarButton}>
            <CalendarDays className="w-4 h-4" aria-hidden />
            Kalender Target
          </Button>
          <Button size="sm" variant="outline" onClick={() => openExport("excel")} className={toolbarButton}>
            <FileSpreadsheet className="w-4 h-4" aria-hidden />
            Unduh Excel
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline" className={toolbarButton}>
                <Printer className="w-4 h-4" aria-hidden />
                Cetak PDF
                <ChevronDown className="w-3.5 h-3.5" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" collisionPadding={12} className="w-72">
              <DropdownMenuLabel className="normal-case tracking-normal text-xs font-semibold">
                {scopeLabel}
              </DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => openExport("pdf", "daily")} className="items-start py-2">
                <Printer className="w-4 h-4 mt-0.5 shrink-0 text-[#006877]" aria-hidden />
                <span className="flex flex-col">
                  <span className="font-semibold">Laporan Harian</span>
                  <span className="text-[#475569]">{formatDateKey(posisi, weekdayDayMonthYear)}</span>
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openExport("pdf", "monthly")} className="items-start py-2">
                <CalendarRange className="w-4 h-4 mt-0.5 shrink-0 text-[#006877]" aria-hidden />
                <span className="flex flex-col">
                  <span className="font-semibold">Laporan Bulanan</span>
                  <span className="text-[#475569]">Kumulatif 1 s.d. {formatDateKey(posisi)}</span>
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <div className="flex flex-col xl:flex-row xl:items-end gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-3 sm:p-4">
        <div className="flex p-1 bg-[#f8fafc] rounded-xl border border-[#e2e8f0] overflow-x-auto" role="tablist" aria-label="Jenis laporan">
          {REPORT_TABS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTab === id}
              onClick={() => setActiveTab(id)}
              className={cn(
                "flex-1 min-h-[40px] px-4 text-xs rounded-lg whitespace-nowrap transition-colors cursor-pointer focus-utility-ring",
                activeTab === id ? "bg-white text-[#006877] font-semibold shadow-xs" : "text-[#475569] hover:text-[#0f172a]"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 xl:ml-auto xl:flex xl:items-end">
          <label className="flex flex-col gap-1 text-xs font-semibold text-[#475569]">
            UP3
            <select
              value={selectedUp3Id}
              onChange={(e) => setSelectedUp3Id(e.target.value)}
              className="bg-[#f8fafc] border border-[#cbd5e1] text-[#0f172a] text-xs font-normal rounded-xl px-3 min-h-[44px] xl:min-w-[200px] focus-utility-ring"
            >
              <option value="">Semua UP3</option>
              {unitsQuery.data?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1">
            <label htmlFor="report-date" className="text-xs font-semibold text-[#475569]">
              {isDaily ? "Tanggal" : "Kumulatif sampai tanggal"}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="report-date"
                type="date"
                value={posisi}
                max={today}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value > today ? today : e.target.value);
                }}
                className="flex-1 bg-[#f8fafc] border border-[#cbd5e1] text-[#0f172a] text-xs rounded-xl px-3 min-h-[44px] focus-utility-ring"
              />
              {posisi !== today && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  className="min-h-[44px] px-2 text-xs font-semibold text-[#006877] hover:underline rounded-lg whitespace-nowrap focus-utility-ring cursor-pointer"
                >
                  Hari ini
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {isDaily ? (
        <ReportQueryState query={dailyQuery} loadingText="Memuat Laporan Harian..." errorTitle="Laporan Harian gagal dimuat.">
          {(daily) => {
            const ulpCount = daily.groups.reduce((n, g) => n + g.ulps.length, 0);
            const perUlp = todayTarget?.dailyTarget ?? 0;
            const source = todayTarget
              ? targetBreakdown([todayTarget]).parts[0]?.source
              : undefined;
            return (
              <>
                <ReportSummary
                  heading={`${formatDateKey(posisi, weekdayDayMonthYear)} • ${scopeLabel}`}
                  realization={daily.grandTotal.dailyRealization}
                  target={daily.grandTotal.dailyTarget}
                  percentage={daily.grandTotal.dailyPercentage}
                  status={daily.grandTotal.status}
                  targetNote={
                    todayTarget
                      ? `Target hari ini ${formatNumber(perUlp)} per ULP (${source ? targetSourceLabel(source) : ""}) × ${ulpCount} ULP.`
                      : null
                  }
                />
                <ReportTable mode="daily" groups={daily.groups} grandTotal={daily.grandTotal} />
              </>
            );
          }}
        </ReportQueryState>
      ) : (
        <ReportQueryState
          query={monthlyQuery}
          loadingText="Memuat Laporan Bulanan..."
          errorTitle="Laporan Bulanan gagal dimuat."
        >
          {(monthly) => {
            const ulpCount = monthly.groups.reduce((n, g) => n + g.ulps.length, 0);
            return (
              <>
                <ReportSummary
                  heading={`Kumulatif 1 s.d. ${formatDateKey(posisi)} • ${scopeLabel}`}
                  realization={monthly.grandTotal.cumulativeRealization}
                  target={monthly.grandTotal.cumulativeTarget}
                  percentage={monthly.grandTotal.cumulativePercentage}
                  status={monthly.grandTotal.status}
                  targetNote={
                    monthBreakdown
                      ? `Target per ULP: ${describeTargetBreakdown(monthBreakdown)}, × ${ulpCount} ULP.`
                      : null
                  }
                />
                {activeTab === "MONTHLY" ? (
                  <ReportTable mode="monthly" groups={monthly.groups} grandTotal={monthly.grandTotal} />
                ) : (
                  <div className="space-y-4">
                    <PerformanceChart groups={monthly.groups} />
                    {pacingQuery.data && <CumulativePacingChart pacingData={pacingQuery.data} />}
                  </div>
                )}
              </>
            );
          }}
        </ReportQueryState>
      )}

      <TargetCalendarModal
        isOpen={isTargetCalendarOpen}
        onClose={() => setIsTargetCalendarOpen(false)}
        initialDate={posisi}
      />
      <ReportMethodModal isOpen={isMethodOpen} onClose={() => setIsMethodOpen(false)} example={methodExample} />
    </div>
  );
}

/** The one answer the page leads with: realisasi against target for the period and UP3 in view. */
function ReportSummary({
  heading,
  realization,
  target,
  percentage,
  status,
  targetNote,
}: {
  heading: string;
  realization: number;
  target: number;
  percentage: number;
  status: AchievementStatus;
  targetNote: string | null;
}) {
  const achieved = status === "TERCAPAI";
  const Icon = achieved ? CheckCircle2 : AlertTriangle;
  return (
    <section
      aria-label="Ringkasan capaian"
      className={cn("mb-4 flex flex-row items-start gap-4 rounded-2xl p-4 sm:p-5", achieved ? "bg-[#f0fdf4]" : "bg-[#fff7ed]")}
    >
      <div
        className={cn(
          "hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white",
          achieved ? "bg-[#22c55e]" : "bg-[#f97316]"
        )}
      >
        <Icon className="h-5 w-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-[13px] text-[#475569]">{heading}</p>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="text-2xl sm:text-3xl font-bold tabular-nums text-[#0f172a]">
            {formatNumber(realization)}
            <span className="ml-2 text-sm font-normal text-[#475569]">dari target {formatNumber(target)}</span>
          </p>
          <p className={cn("text-sm font-semibold tabular-nums", achieved ? "text-[#15803d]" : "text-[#b45309]")}>
            {percentage.toFixed(1)}% • {status}
          </p>
        </div>
        {targetNote && <p className="text-xs text-[#475569] break-words">{targetNote}</p>}
      </div>
    </section>
  );
}

interface ReportQuery<TData> {
  data: TData | undefined;
  isLoading: boolean;
  isError: boolean;
  error: { message: string } | null;
  refetch: () => unknown;
}

/** Shows the loading or error state of a report query, and the report itself once it has data. */
function ReportQueryState<TData>({
  query,
  loadingText,
  errorTitle,
  children,
}: {
  query: ReportQuery<TData>;
  loadingText: string;
  errorTitle: string;
  children: (data: TData) => React.ReactNode;
}) {
  if (query.isLoading) {
    return (
      <div className="h-64 flex flex-col items-center justify-center space-y-2 bg-white border border-[#e2e8f0] rounded-2xl" role="status">
        <Loader2 className="w-6 h-6 animate-spin text-[#00a2b9]" aria-hidden />
        <span className="text-xs text-[#64748b]">{loadingText}</span>
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="p-6 bg-[#fef2f2] rounded-2xl text-center space-y-3" role="alert">
        <p className="text-sm font-semibold text-[#b91c1c]">{errorTitle}</p>
        <p className="text-xs text-[#7f1d1d]">{query.error?.message || "Server laporan tidak dapat dihubungi."}</p>
        <Button
          type="button"
          variant="outline"
          onClick={() => query.refetch()}
          className="min-h-[44px] px-4 rounded-xl border-[#fca5a5] bg-white text-[#b91c1c] hover:bg-[#fef2f2] text-xs font-semibold"
        >
          Muat ulang
        </Button>
      </div>
    );
  }

  if (query.data === undefined) return null;
  return <div>{children(query.data)}</div>;
}
