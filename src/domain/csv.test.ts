import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("CSV export safety", () => {
  it("neutralizes spreadsheet formula prefixes in string cells", () => {
    const csv = toCsv([
      { equals: "=1+1", plus: "+cmd", minus: "-SUM(1,1)", at: "@HYPERLINK(\"https://example.test\")", tabbed: "\t=1+1" }
    ]);

    expect(csv).toContain("\"'=1+1\"");
    expect(csv).toContain("\"'+cmd\"");
    expect(csv).toContain("\"'-SUM(1,1)\"");
    expect(csv).toContain("\"'@HYPERLINK(\\\"https://example.test\\\")\"");
    expect(csv).toContain("\"'\\t=1+1\"");
  });

  it("preserves normal CSV quoting and numeric cells", () => {
    const csv = toCsv([{ note: "safe, quoted", amount: 12 }]);

    expect(csv).toBe("note,amount\n\"safe, quoted\",12");
  });
});
