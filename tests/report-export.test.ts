import { describe, expect, it } from "vitest";
import {
  buildCsvContent,
  buildExcelXmlContent,
  formatLocaleAmount,
} from "@/lib/accounting/report-export";

describe("Financial Report Export & Formatting", () => {
  const meta = {
    organizationName: "Padma Trading, Ltd.",
    reportTitle: "Balance Sheet",
    periodLabel: "As of: 2026-08-31",
    currency: "BDT",
    generatedAt: "2026-12-25",
  };

  it("formats positive and negative decimal strings for English and Bangla locales", () => {
    expect(formatLocaleAmount("1250.50", "en")).toBe("1,250.50");
    expect(formatLocaleAmount("-300.25", "en")).toBe("-300.25");
    const bnFormatted = formatLocaleAmount("1250.50", "bn");
    expect(bnFormatted.length).toBeGreaterThan(0);
    expect(bnFormatted).not.toBe("NaN");
  });

  it("builds UTF-8 BOM CSV preserving exact server values and escaping commas", () => {
    const csv = buildCsvContent(
      meta,
      ["Section", "Account", "Amount (BDT)"],
      [
        ["Assets", "1010 - Cash", "1250.50"],
        ["Cash Flow", "Equipment", "-500.00"],
      ]
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Padma Trading, Ltd.",Balance Sheet');
    expect(csv).toContain("Currency,BDT");
    expect(csv).toContain("Assets,1010 - Cash,1250.50");
    expect(csv).toContain("Cash Flow,Equipment,-500.00");
  });

  it("builds valid Excel SpreadsheetML XML with numeric cell typing and XML escaping", () => {
    const xml = buildExcelXmlContent(
      { ...meta, organizationName: "A & B <Corp>" },
      ["Metric", "Current"],
      [
        ["Net Revenue", "950.00"],
        ["Net Loss", "-120.50"],
      ]
    );

    expect(xml).toContain('<?mso-application progid="Excel.Sheet"?>');
    expect(xml).toContain("A &amp; B &lt;Corp&gt;");
    expect(xml).toContain('<Data ss:Type="Number">950.00</Data>');
    expect(xml).toContain('<Data ss:Type="Number">-120.50</Data>');
  });
});
