"use client";

import { useTranslations } from "next-intl";
import { Download, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  buildCsvContent,
  buildExcelXmlContent,
  triggerFileDownload,
  type ReportExportMetadata,
} from "@/lib/accounting/report-export";

interface ReportToolbarProps {
  filenameBase: string;
  metadata: ReportExportMetadata;
  headers: string[];
  rows: Array<Array<string | number>>;
}

export function ReportToolbar({
  filenameBase,
  metadata,
  headers,
  rows,
}: ReportToolbarProps) {
  const t = useTranslations("accounting.exports");

  function handleCsvExport() {
    const csv = buildCsvContent(metadata, headers, rows);
    triggerFileDownload(`${filenameBase}.csv`, csv, "text/csv;charset=utf-8;");
  }

  function handleExcelExport() {
    const xml = buildExcelXmlContent(metadata, headers, rows);
    triggerFileDownload(
      `${filenameBase}.xls`,
      xml,
      "application/vnd.ms-excel;charset=utf-8;"
    );
  }

  function handlePrint() {
    window.print();
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <Button type="button" variant="outline" size="sm" onClick={handlePrint}>
        <Printer className="h-4 w-4" />
        {t("printPdf")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleExcelExport}
      >
        <FileSpreadsheet className="h-4 w-4" />
        {t("exportExcel")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={handleCsvExport}
      >
        <Download className="h-4 w-4" />
        {t("exportCsv")}
      </Button>
    </div>
  );
}

export function ReportPrintHeader({
  metadata,
}: {
  metadata: ReportExportMetadata;
}) {
  const t = useTranslations("accounting.exports");

  return (
    <div className="hidden border-b border-slate-300 pb-4 mb-6 print:block">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
        {metadata.organizationName}
      </p>
      <h2 className="mt-1 text-xl font-bold text-slate-900">
        {metadata.reportTitle}
      </h2>
      <div className="mt-2 flex flex-wrap gap-6 text-xs text-slate-600">
        <span>{metadata.periodLabel}</span>
        <span>
          {t("currencyLabel")}: {metadata.currency}
        </span>
        <span>
          {t("generatedOn")}: {metadata.generatedAt}
        </span>
      </div>
    </div>
  );
}
