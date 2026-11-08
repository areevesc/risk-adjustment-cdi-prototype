type CsvValue = string | number | null | undefined;

const spreadsheetFormulaPattern = /^[\s]*[=+\-@]/;

export function escapeCsvCell(value: CsvValue) {
  if (typeof value !== "string") return JSON.stringify(value ?? "");
  const spreadsheetSafeValue = spreadsheetFormulaPattern.test(value) ? `'${value}` : value;
  return JSON.stringify(spreadsheetSafeValue);
}

export function toCsv(rows: Record<string, string | number>[]) {
  if (rows.length === 0) return "No rows";
  const headers = Object.keys(rows[0]);
  return [headers.join(","), ...rows.map((row) => headers.map((header) => escapeCsvCell(row[header])).join(","))].join("\n");
}
