/**
 * Total of an invoice, in cents: the sum of quantity × unit price over its lines.
 *
 * @param {{ lines: { description: string, quantity: number, unitPriceCents: number }[] }} invoice
 * @returns {number}
 */
export function invoiceTotal(invoice) {
  let total = 0;
  for (const line of invoice.lines) {
    total += line.quantity * line.unitPriceCents;
  }
  return total;
}
