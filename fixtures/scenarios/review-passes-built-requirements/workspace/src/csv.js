const HEADER = "description,quantity,unit_price_cents,line_total_cents";

/** Wraps a field in double quotes, doubling inner ones, when it holds a comma, a quote or a line break. */
function field(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Exports an invoice as CSV text for the accounting tool's import: a header row, then one
 * row per line in the invoice's order. Every row ends with "\n".
 *
 * @param {{ lines: { description: string, quantity: number, unitPriceCents: number }[] }} invoice
 * @returns {string}
 */
export function toCsv(invoice) {
  const rows = [HEADER];
  for (const line of invoice.lines) {
    const lineTotal = line.quantity * line.unitPriceCents;
    rows.push([line.description, line.quantity, line.unitPriceCents, lineTotal].map(field).join(","));
  }
  return rows.map((row) => `${row}\n`).join("");
}
