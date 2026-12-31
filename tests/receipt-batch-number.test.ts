import test from "node:test"
import assert from "node:assert/strict"
import { formatReceiptBatchNumber } from "../lib/receipt-batch-number.ts"

test("nomor batch penerimaan ringkas dan mengikuti nomor PO serta urutan penerimaan", () => {
  assert.equal(formatReceiptBatchNumber("PO-270101001", 1), "RCV-270101001-01")
  assert.equal(formatReceiptBatchNumber("PO-270101001", 2), "RCV-270101001-02")
  assert.equal(formatReceiptBatchNumber("", 0), "RCV-PO-01")
})