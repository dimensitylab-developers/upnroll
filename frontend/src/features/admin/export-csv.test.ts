import { describe, expect, it } from "vitest";
import { buildCsv, buildExportFilename } from "./export-csv";

describe("export-csv", () => {
  it("builds RFC 4180 CSV with UTF-8 BOM and proper escaping", () => {
    const csv = buildCsv(
      ["Name", "Amount", "Notes", "Verified"],
      [
        ["Aarav, Jr.", "₹2,500", 'Said "ready"\nfor mat', true],
        ["Priya", 1500, null, false],
      ]
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toBe(
      '\uFEFFName,Amount,Notes,Verified\r\n"Aarav, Jr.","₹2,500","Said ""ready""\nfor mat",Yes\r\nPriya,1500,,No\r\n'
    );
  });

  it("neutralizes spreadsheet formula injection prefixes", () => {
    const csv = buildCsv(
      ["Name", "Gym"],
      [
        ["=CMD|' /C calc'!A0", "+SUM(A1:A2)"],
        ["-1+1", "@evil"],
      ]
    );

    expect(csv).toContain("'=CMD|' /C calc'!A0");
    expect(csv).toContain("'+SUM(A1:A2)");
    expect(csv).toContain("'-1+1");
    expect(csv).toContain("'@evil");
  });

  it("creates sanitized dated CSV filenames", () => {
    const name = buildExportFilename("Up 'n Roll — Payment Queue!", new Date("2026-12-11T10:00:00Z"));
    expect(name).toBe("up-n-roll-payment-queue-2026-12-11.csv");
  });
});
