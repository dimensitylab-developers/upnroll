"use client";

import { FileSpreadsheet } from "lucide-react";
import { buildCsv, buildExportFilename, type CsvCell } from "../export-csv";

type ExportSheetButtonProps = {
  filename: string;
  headers: readonly string[];
  rows: readonly (readonly CsvCell[])[];
  label?: string;
};

/**
 * Downloads the current admin list/sheet as a UTF-8 CSV file ready to open
 * directly in Google Sheets or Microsoft Excel.
 */
export function ExportSheetButton({
  filename,
  headers,
  rows,
  label = "Export to Sheet",
}: ExportSheetButtonProps) {
  function handleExport() {
    if (rows.length === 0) return;
    const csv = buildCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = buildExportFilename(filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/15 pt-3">
      <p className="text-xs text-muted-foreground">
        {rows.length} {rows.length === 1 ? "entry" : "entries"} ready for Google Sheets / Excel (.csv)
      </p>
      <button
        type="button"
        onClick={handleExport}
        disabled={rows.length === 0}
        className="inline-flex min-h-9 cursor-pointer items-center gap-2 border-2 border-black bg-black px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-white shadow-[3px_3px_0_0_#c8102e] transition-transform hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <FileSpreadsheet className="size-3.5 text-brand-red" aria-hidden="true" />
        <span>{label}</span>
      </button>
    </div>
  );
}
