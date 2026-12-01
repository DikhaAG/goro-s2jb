"use client";

import { useMemo, useState } from "react";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ExpandedState,
  type FilterFn,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ChevronDown, ChevronRight, ArrowDown, ArrowUp, ArrowUpDown, Search, X } from "lucide-react";
import { cn, formatNumber } from "@/lib/utils";
import type { UnitRow } from "./unitRows";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface TableMeta<TData extends RowData> {
    onAddUlp?: (up3: UnitRow) => void;
    onEditUnit?: (row: UnitRow) => void;
    onDeleteUnit?: (row: UnitRow) => void;
  }
}

const matchesUnit: FilterFn<UnitRow> = (row, _columnId, filterValue: string) =>
  row.original.searchText.includes(filterValue.trim().toUpperCase());

const column = createColumnHelper<UnitRow>();

const rowActionClass =
  "inline-flex min-h-[44px] items-center rounded-lg px-3 text-sm font-semibold text-[#006877] transition hover:bg-[#f0f3ff] focus-utility-ring";

// Defined once at module scope: TanStack recomputes the whole model when the columns reference changes.
const columns = [
  column.accessor("code", {
    header: "Kode",
    cell: ({ row, getValue }) => {
      if (row.original.kind === "ULP") {
        return <span className="block pl-11 text-[#334155]">{getValue()}</span>;
      }
      const canToggle = row.getCanExpand();
      return (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={row.getToggleExpandedHandler()}
            disabled={!canToggle}
            aria-expanded={canToggle ? row.getIsExpanded() : undefined}
            aria-label={`${row.getIsExpanded() ? "Sembunyikan" : "Tampilkan"} ULP di ${row.original.name}`}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#475569] transition hover:bg-[#f1f5f9] focus-utility-ring disabled:invisible"
          >
            {row.getIsExpanded() ? (
              <ChevronDown className="h-4 w-4" aria-hidden />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden />
            )}
          </button>
          <span className="font-semibold text-[#0f172a]">{getValue()}</span>
        </div>
      );
    },
  }),
  column.accessor("name", {
    header: "Nama unit",
    cell: ({ row, getValue }) => (
      <span className={row.original.kind === "UP3" ? "font-semibold text-[#0f172a]" : "text-[#1e293b]"}>
        {getValue()}
      </span>
    ),
  }),
  column.accessor("ulpCount", {
    header: "ULP",
    enableSorting: false,
    meta: { align: "right" },
    cell: ({ getValue }) => {
      const value = getValue();
      return value === null ? null : formatNumber(value);
    },
  }),
  column.accessor("userCount", {
    header: "Pengguna",
    sortDescFirst: true,
    meta: { align: "right" },
    cell: ({ getValue }) => formatNumber(getValue()),
  }),
  column.accessor("reviewCount", {
    header: "Ulasan",
    sortDescFirst: true,
    meta: { align: "right" },
    cell: ({ getValue }) => formatNumber(getValue()),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Aksi</span>,
    meta: { align: "right" },
    cell: ({ row, table }) => {
      const unit = row.original;
      const { onAddUlp, onEditUnit, onDeleteUnit } = table.options.meta ?? {};
      return (
        <div className="flex justify-end gap-1 whitespace-nowrap">
          {unit.kind === "UP3" && (
            <button
              type="button"
              className={rowActionClass}
              onClick={() => onAddUlp?.(unit)}
              aria-label={`Tambah ULP di ${unit.name}`}
            >
              + ULP
            </button>
          )}
          <button
            type="button"
            className={rowActionClass}
            onClick={() => onEditUnit?.(unit)}
            aria-label={`Ubah ${unit.name}`}
          >
            Ubah
          </button>
          <button
            type="button"
            className={cn(rowActionClass, "text-[#b91c1c] hover:bg-[#fef2f2]")}
            onClick={() => onDeleteUnit?.(unit)}
            aria-label={`Hapus ${unit.name}`}
          >
            Hapus
          </button>
        </div>
      );
    },
  }),
];

interface UnitTableProps {
  rows: UnitRow[];
  onAddUlp: (up3: UnitRow) => void;
  onEditUnit: (row: UnitRow) => void;
  onDeleteUnit: (row: UnitRow) => void;
}

export function UnitTable({ rows, onAddUlp, onEditUnit, onDeleteUnit }: UnitTableProps) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([{ id: "code", desc: false }]);
  // 7 UP3 and 46 ULP fit on one screen, so the hierarchy starts open and needs no pagination.
  const [expanded, setExpanded] = useState<ExpandedState>(true);

  const isFiltering = globalFilter.trim().length > 0;
  const meta = useMemo(() => ({ onAddUlp, onEditUnit, onDeleteUnit }), [onAddUlp, onEditUnit, onDeleteUnit]);

  const table = useReactTable({
    data: rows,
    columns,
    meta,
    state: {
      globalFilter,
      sorting,
      // A search result is useless if its parent row is collapsed, so filtering forces every group open.
      expanded: isFiltering ? true : expanded,
    },
    getRowId: (row) => `${row.kind}:${row.id}`,
    getSubRows: (row) => row.subRows,
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onExpandedChange: setExpanded,
    globalFilterFn: matchesUnit,
    getColumnCanGlobalFilter: (col) => col.id === "code",
    // Keep a UP3 row whenever one of its ULP matches.
    filterFromLeafRows: true,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
  });

  const visibleRows = table.getRowModel().rows;
  const matchedUlps = visibleRows.filter((row) => row.original.kind === "ULP").length;
  const totalUlps = rows.reduce((sum, up3) => sum + (up3.subRows?.length ?? 0), 0);
  const totalReviews = rows.reduce((sum, up3) => sum + up3.reviewCount, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <label htmlFor="unit-search" className="sr-only">
            Cari kode atau nama unit
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]" aria-hidden />
          <input
            id="unit-search"
            type="search"
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Cari kode atau nama unit"
            autoComplete="off"
            className="min-h-[44px] w-full rounded-lg border border-[#cbd5e1] bg-[#f8fafc] py-2 pl-10 pr-11 text-sm text-[#0f172a] placeholder:text-[#64748b] focus-visible:border-[#00a2b9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00a2b9]"
          />
          {isFiltering && (
            <button
              type="button"
              onClick={() => setGlobalFilter("")}
              aria-label="Hapus pencarian"
              className="absolute right-0 top-0 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748b] hover:text-[#0f172a] focus-utility-ring"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
        <p className="text-sm text-[#64748b]" aria-live="polite">
          {isFiltering
            ? `${matchedUlps} dari ${totalUlps} ULP cocok`
            : `${rows.length} UP3 • ${totalUlps} ULP • ${formatNumber(totalReviews)} ulasan tercatat`}
        </p>
      </div>

      {/* relative: the sr-only header text is absolutely positioned and would otherwise widen the page on mobile. */}
      <div className="relative overflow-x-auto rounded-2xl border border-[#e2e8f0] bg-white">
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <caption className="sr-only">
            Daftar UP3 dan ULP di bawah UID S2JB, dengan jumlah pengguna dan ulasan yang memakai tiap unit
          </caption>
          <thead className="bg-[#f8fafc]">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-[#e2e8f0]">
                {headerGroup.headers.map((header) => {
                  const align = header.column.columnDef.meta?.align;
                  const sorted = header.column.getIsSorted();
                  const content = flexRender(header.column.columnDef.header, header.getContext());
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      className={cn(
                        "px-4 py-2 text-xs font-semibold text-[#475569]",
                        align === "right" ? "text-right" : "text-left",
                        header.column.id === "code" && "pl-[60px]"
                      )}
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex min-h-[36px] items-center gap-1 rounded-md hover:text-[#0f172a] focus-utility-ring",
                            align === "right" && "flex-row-reverse"
                          )}
                        >
                          {content}
                          {sorted === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                          ) : sorted === "desc" ? (
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <ArrowUpDown className="h-3.5 w-3.5 text-[#94a3b8]" aria-hidden />
                          )}
                        </button>
                      ) : (
                        content
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-10 text-center">
                  <p className="text-sm text-[#1e293b]">Tidak ada unit dengan kode atau nama &ldquo;{globalFilter.trim()}&rdquo;.</p>
                  <button type="button" onClick={() => setGlobalFilter("")} className={cn(rowActionClass, "mt-2")}>
                    Hapus pencarian
                  </button>
                </td>
              </tr>
            ) : (
              visibleRows.map((row) => (
                <tr
                  key={row.id}
                  className={cn(
                    "border-b border-[#f1f5f9] last:border-b-0",
                    // UP3 rows carry the tint so each group reads as one block when scanning down the list.
                    row.original.kind === "UP3" ? "bg-[#f0f3ff]" : "hover:bg-[#f8fafc]"
                  )}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(
                        "px-4 py-1 tabular-nums",
                        cell.column.columnDef.meta?.align === "right" ? "text-right" : "text-left",
                        cell.column.id === "code" && "pl-2"
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
