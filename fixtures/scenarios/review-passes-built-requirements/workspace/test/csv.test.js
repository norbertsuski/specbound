import { test } from "node:test";
import assert from "node:assert/strict";
import { toCsv } from "../src/csv.js";

test("header row, then one row per line in the invoice's order", () => {
  const invoice = {
    lines: [
      { description: "Design work", quantity: 3, unitPriceCents: 5000 },
      { description: "Hosting", quantity: 1, unitPriceCents: 1250 },
    ],
  };
  assert.equal(
    toCsv(invoice),
    "description,quantity,unit_price_cents,line_total_cents\n" +
      "Design work,3,5000,15000\n" +
      "Hosting,1,1250,1250\n",
  );
});

test("an invoice with no lines exports only the header row", () => {
  assert.equal(toCsv({ lines: [] }), "description,quantity,unit_price_cents,line_total_cents\n");
});

test("a field with a comma, a double quote or a line break is quoted, inner quotes doubled", () => {
  const invoice = {
    lines: [
      { description: 'Logo, "final" version', quantity: 1, unitPriceCents: 20000 },
      { description: "Two\nlines", quantity: 2, unitPriceCents: 100 },
    ],
  };
  assert.equal(
    toCsv(invoice),
    "description,quantity,unit_price_cents,line_total_cents\n" +
      '"Logo, ""final"" version",1,20000,20000\n' +
      '"Two\nlines",2,100,200\n',
  );
});
