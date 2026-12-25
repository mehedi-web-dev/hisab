export interface ReportExportMetadata {
  organizationName: string;
  reportTitle: string;
  periodLabel: string;
  currency: string;
  generatedAt: string;
}

/**
 * Formats a server-provided decimal string for locale-aware UI display
 * without performing authoritative arithmetic on the frontend.
 */
export function formatLocaleAmount(
  value: string,
  locale: string
): string {
  const trimmed = value.trim();
  if (!trimmed) return "0.00";
  const num = Number(trimmed);
  if (Number.isNaN(num)) return trimmed;

  return new Intl.NumberFormat(locale === "bn" ? "bn-BD" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function escapeCsvCell(cell: string): string {
  const needsQuotes =
    cell.includes(",") ||
    cell.includes('"') ||
    cell.includes("\n") ||
    cell.includes("\r");
  const escaped = cell.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

/**
 * Builds UTF-8 BOM CSV content preserving exact server-provided financial values.
 */
export function buildCsvContent(
  meta: ReportExportMetadata,
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const lines: string[] = [
    [meta.organizationName, meta.reportTitle].map(escapeCsvCell).join(","),
    ["Period", meta.periodLabel].map(escapeCsvCell).join(","),
    ["Currency", meta.currency].map(escapeCsvCell).join(","),
    ["Generated", meta.generatedAt].map(escapeCsvCell).join(","),
    "",
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) =>
      row.map((cell) => escapeCsvCell(String(cell))).join(",")
    ),
  ];

  return "\uFEFF" + lines.join("\r\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Builds Excel-compatible SpreadsheetML (.xls) XML preserving exact server decimal strings.
 */
export function buildExcelXmlContent(
  meta: ReportExportMetadata,
  headers: string[],
  rows: Array<Array<string | number>>
): string {
  const allRows: Array<Array<string | number>> = [
    [meta.organizationName, meta.reportTitle],
    ["Period", meta.periodLabel],
    ["Currency", meta.currency],
    ["Generated", meta.generatedAt],
    [],
    headers,
    ...rows,
  ];

  const xmlRows = allRows
    .map((row, idx) => {
      const isHeader = idx === 5;
      const cells = row
        .map((cell) => {
          const str = String(cell);
          const isNumeric =
            idx > 5 && /^-?\d+(?:\.\d+)?$/.test(str);
          const type = isNumeric ? "Number" : "String";
          const styleAttr = isHeader ? ' ss:StyleID="Header"' : "";
          return `<Cell${styleAttr}><Data ss:Type="${type}">${escapeXml(str)}</Data></Cell>`;
        })
        .join("");
      return `<Row>${cells}</Row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Report">
  <Table>${xmlRows}</Table>
 </Worksheet>
</Workbook>`;
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
