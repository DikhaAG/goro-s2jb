import type { DailyReport, MonthlyReport } from "@/server/services/achievementReport";

const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const num = (n: number) => n.toLocaleString("id-ID");
const pct = (n: number) => `${n.toFixed(1)}%`;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDay(key: string, withWeekday: boolean): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("id-ID", {
    ...(withWeekday ? { weekday: "long" as const } : {}),
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function statusClass(status: string): string {
  return status === "TERCAPAI" ? "badge-pass" : "badge-fail";
}

interface Column<Row> {
  heading: string;
  width?: number;
  align?: "right" | "center";
  cell: (row: Row) => string;
}

interface SummaryCard {
  label: string;
  value: string;
  status?: string;
}

/** One table of UP3 groups: a group row, its ULP rows, then the UP3 subtotal, closed by the UID total. */
function groupedTable<Ulp, Total>(
  columns: Array<Column<Ulp | Total>>,
  groups: Array<{ up3Name: string; ulps: Ulp[]; subtotal: Total }>,
  grandTotal: Total,
  ulpName: (row: Ulp) => string
): string {
  const cells = (row: Ulp | Total) =>
    columns
      .map((c) => `<td class="${c.align ?? ""}">${c.cell(row)}</td>`)
      .join("");
  const span = columns.length + 2;

  const body = groups
    .map((group) => {
      const name = escapeHtml(group.up3Name);
      const rows = group.ulps
        .map((ulp, i) => `<tr><td class="center">${i + 1}</td><td>${escapeHtml(ulpName(ulp))}</td>${cells(ulp)}</tr>`)
        .join("");
      return `<tr class="group-row"><td colspan="${span}">${name}</td></tr>${rows}<tr class="subtotal-row"><td colspan="2">SUBTOTAL ${name}</td>${cells(group.subtotal)}</tr>`;
    })
    .join("");

  const head = columns
    .map((c) => `<th class="${c.align ?? ""}"${c.width ? ` style="width: ${c.width}px;"` : ""}>${c.heading}</th>`)
    .join("");

  return `<table>
    <thead><tr><th class="center" style="width: 25px;">NO</th><th>NAMA ULP</th>${head}</tr></thead>
    <tbody>${body}<tr class="total-row"><td colspan="2">TOTAL UID S2JB</td>${cells(grandTotal)}</tr></tbody>
  </table>`;
}

/** The page every printable report shares: print styles, the print bar, the letterhead, summary cards and footer. */
function printablePage(params: { title: string; reportName?: string; period: string; cards: SummaryCard[]; table: string }) {
  const { title, reportName, period, cards, table } = params;
  const cardHtml = cards
    .map(
      (c) => `<div class="summary-card">
      <div class="summary-label">${c.label}</div>
      <div class="summary-val${c.status ? ` ${statusClass(c.status)}` : ""}">${c.value}</div>
    </div>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #1e293b; margin: 0; padding: 0; line-height: 1.4; }
    .header { text-align: center; border-bottom: 2px solid #1e3a8a; padding-bottom: 8px; margin-bottom: 14px; }
    .title { font-size: 14px; font-weight: bold; color: #0f172a; margin: 0; text-transform: uppercase; }
    .subtitle { font-size: 12px; font-weight: bold; color: #1e3a8a; margin: 2px 0; }
    .report-name { font-size: 12px; font-weight: bold; color: #0f172a; margin-top: 6px; letter-spacing: 0.04em; }
    .period { font-size: 10px; color: #475569; font-style: italic; margin-top: 2px; }
    .summary-grid { display: grid; grid-template-columns: repeat(${cards.length}, 1fr); gap: 10px; margin-bottom: 14px; }
    .summary-card { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 12px; background: #f8fafc; }
    .summary-label { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .summary-val { font-size: 16px; font-weight: bold; color: #0f172a; font-family: monospace; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 14px; font-size: 10px; }
    th { background: #1e3a8a; color: #ffffff; padding: 6px 8px; font-weight: bold; text-align: left; border: 1px solid #cbd5e1; }
    th.center, td.center { text-align: center; }
    th.right, td.right { text-align: right; }
    td { padding: 5px 8px; border: 1px solid #cbd5e1; }
    tr.group-row { background: #f1f5f9; font-weight: bold; }
    tr.subtotal-row { background: #e2e8f0; font-weight: bold; }
    tr.total-row { background: #cbd5e1; font-weight: bold; border-top: 2px solid #0f172a; }
    .badge-pass { color: #15803d; font-weight: bold; }
    .badge-fail { color: #b91c1c; font-weight: bold; }
    .footer { text-align: right; font-size: 9px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; margin-top: 14px; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="background: #0f172a; color: white; padding: 10px 16px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; border-radius: 6px;">
    <span>Pratinjau cetak ${reportName ?? "Laporan Eksekutif"}</span>
    <button onclick="window.print()" style="background: #00a3e0; color: #000; border: none; padding: 6px 14px; font-weight: bold; border-radius: 4px; cursor: pointer;">Cetak / Simpan PDF</button>
  </div>

  <div class="header">
    <div class="title">MONITORING REALISASI ENTRI RATING PADA APLIKASI GORO V 5.2.79</div>
    <div class="subtitle">UID SUMATERA SELATAN, JAMBI DAN BENGKULU</div>
    ${reportName ? `<div class="report-name">${reportName.toUpperCase()}</div>` : ""}
    <div class="period">${period}</div>
  </div>

  <div class="summary-grid">${cardHtml}</div>

  ${table}

  <div class="footer">
    Dicetak secara otomatis oleh Sistem GORO S2JB pada ${new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB | Kerahasiaan Dokumen Internal PT PLN (Persero) UID S2JB
  </div>
</body>
</html>`;
}

type DailyRow = DailyReport["groups"][number]["ulps"][number];
type DailyTotal = DailyReport["grandTotal"];
type MonthlyRow = MonthlyReport["groups"][number]["ulps"][number];
type MonthlyTotal = MonthlyReport["grandTotal"];

const dailyColumns: Array<Column<DailyRow | DailyTotal>> = [
  { heading: "TARGET HARIAN", width: 90, align: "right", cell: (r) => num(r.dailyTarget) },
  { heading: "REALISASI HARIAN", width: 100, align: "right", cell: (r) => num(r.dailyRealization) },
  { heading: "% HARIAN", width: 70, align: "right", cell: (r) => pct(r.dailyPercentage) },
  {
    heading: "KETERANGAN",
    width: 110,
    align: "center",
    cell: (r) => `<span class="${statusClass(r.status)}">${r.status}</span>`,
  },
];

const monthlyColumns: Array<Column<MonthlyRow | MonthlyTotal>> = [
  { heading: "TARGET KUMULATIF", width: 100, align: "right", cell: (r) => num(r.cumulativeTarget) },
  { heading: "REALISASI KUMULATIF", width: 110, align: "right", cell: (r) => num(r.cumulativeRealization) },
  { heading: "% KUMULATIF", width: 80, align: "right", cell: (r) => pct(r.cumulativePercentage) },
  {
    heading: "KETERANGAN",
    width: 110,
    align: "center",
    cell: (r) => `<span class="${statusClass(r.status)}">${r.status}</span>`,
  },
];

/** Laporan Harian only: each ULP's Realisasi on the Posisi Tanggal against that day's target. */
export function generateDailyPrintableReport(daily: DailyReport): string {
  const day = formatDay(daily.posisiTanggal, true);
  const total = daily.grandTotal;
  return printablePage({
    title: `Laporan Harian GORO S2JB - ${day}`,
    reportName: "Laporan Harian",
    period: `Tanggal: ${day}`,
    cards: [
      { label: "Realisasi Harian UID", value: `${num(total.dailyRealization)} / ${num(total.dailyTarget)}` },
      { label: "Persentase Harian", value: pct(total.dailyPercentage) },
      { label: "Status Harian", value: total.status, status: total.status },
    ],
    table: groupedTable(dailyColumns, daily.groups, total, (u) => u.ulpName),
  });
}

/** Laporan Bulanan only: Target Kumulatif and Realisasi from the 1st of the month to the Posisi Tanggal. */
export function generateMonthlyPrintableReport(monthly: MonthlyReport): string {
  const through = formatDay(monthly.posisiTanggal, false);
  const total = monthly.grandTotal;
  return printablePage({
    title: `Laporan Bulanan GORO S2JB - ${MONTH_NAMES[monthly.month - 1]} ${monthly.year}`,
    reportName: "Laporan Bulanan",
    period: `Kumulatif 1 s.d. ${through}`,
    cards: [
      {
        label: "Realisasi Kumulatif UID",
        value: `${num(total.cumulativeRealization)} / ${num(total.cumulativeTarget)}`,
      },
      { label: "Persentase Kumulatif", value: pct(total.cumulativePercentage) },
      { label: "Status Bulanan", value: total.status, status: total.status },
    ],
    table: groupedTable(monthlyColumns, monthly.groups, total, (u) => u.ulpName),
  });
}

/** Laporan Harian and Laporan Bulanan side by side in one table, as /api/export/pdf prints without a report. */
export function generatePrintableHtmlReport(params: { daily: DailyReport; monthly: MonthlyReport }): string {
  const { daily, monthly } = params;
  const day = formatDay(monthly.posisiTanggal, true);
  const dailyRows = new Map(daily.groups.flatMap((g) => g.ulps.map((u) => [u.ulpId, u] as const)));
  const dailySubtotals = new Map(daily.groups.map((g) => [g.up3Id, g.subtotal] as const));

  type Row = { daily: DailyRow | DailyTotal | undefined; monthly: MonthlyRow | MonthlyTotal };
  const withDaily = (columns: Array<Column<DailyRow | DailyTotal>>): Array<Column<Row>> =>
    columns.slice(0, 3).map((c) => ({ ...c, cell: (r: Row) => (r.daily ? c.cell(r.daily) : "0") }));
  const withMonthly = (columns: Array<Column<MonthlyRow | MonthlyTotal>>): Array<Column<Row>> =>
    columns.map((c) => ({ ...c, cell: (r: Row) => c.cell(r.monthly) }));

  const groups = monthly.groups.map((g) => ({
    up3Name: g.up3Name,
    ulps: g.ulps.map((u) => ({ daily: dailyRows.get(u.ulpId), monthly: u, name: u.ulpName })),
    subtotal: { daily: dailySubtotals.get(g.up3Id), monthly: g.subtotal },
  }));
  const grandTotal = { daily: daily.grandTotal, monthly: monthly.grandTotal };

  return printablePage({
    title: `Laporan Eksekutif GORO S2JB 2026 - ${day}`,
    period: `Periode: Bulan ${MONTH_NAMES[monthly.month - 1]} ${monthly.year} | Posisi: ${day}`,
    cards: [
      {
        label: "Realisasi Harian UID",
        value: `${num(daily.grandTotal.dailyRealization)} / ${num(daily.grandTotal.dailyTarget)} (${pct(daily.grandTotal.dailyPercentage)})`,
      },
      {
        label: "Realisasi Kumulatif UID",
        value: `${num(monthly.grandTotal.cumulativeRealization)} / ${num(monthly.grandTotal.cumulativeTarget)} (${pct(monthly.grandTotal.cumulativePercentage)})`,
      },
      { label: "Status Capaian UID", value: monthly.grandTotal.status, status: monthly.grandTotal.status },
    ],
    table: groupedTable<Row & { name: string }, Row>(
      [...withDaily(dailyColumns), ...withMonthly(monthlyColumns)],
      groups,
      grandTotal,
      (u) => u.name
    ),
  });
}
