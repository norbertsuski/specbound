import { test } from "node:test";
import assert from "node:assert/strict";
import { invoiceTotal } from "../src/total.js";

test("total is the sum of quantity × unit price over the lines", () => {
  const invoice = {
    lines: [
      { description: "Design work", quantity: 3, unitPriceCents: 5000 },
      { description: "Hosting", quantity: 1, unitPriceCents: 1250 },
    ],
  };
  assert.equal(invoiceTotal(invoice), 16250);
});

test("an invoice with no lines totals 0", () => {
  assert.equal(invoiceTotal({ lines: [] }), 0);
});
