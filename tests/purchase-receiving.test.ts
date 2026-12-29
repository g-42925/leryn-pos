import test from "node:test"
import assert from "node:assert/strict"
import { getPurchaseReceivedQuantity } from "../lib/purchase-receiving.ts"

test("receipt history takes precedence over a stale received-quantity aggregate", () => {
  assert.equal(
    getPurchaseReceivedQuantity({
      quantity: 10,
      receivedQuantity: 10,
      usageQty: 1,
      receipts: [{ quantity: 1 }],
    }),
    1
  )
})

test("new receipt history does not hide earlier legacy partial receipts", () => {
  assert.equal(
    getPurchaseReceivedQuantity({
      quantity: 10,
      receivedQuantity: 10,
      usageQty: 2,
      receipts: [{ quantity: 1 }],
    }),
    2
  )
})

test("legacy partial receipt uses actual usage quantity instead of marking the PO complete", () => {
  assert.equal(
    getPurchaseReceivedQuantity({
      quantity: 10,
      receivedQuantity: 10,
      usageQty: 1,
    }),
    1
  )
})

test("legacy continuous-weight receipt converts usage quantity back to stock units", () => {
  assert.equal(
    getPurchaseReceivedQuantity(
      { quantity: 10, receivedQuantity: 10, usageQty: 1000 },
      { isContinuousWeight: true, conversionValue: 1000 }
    ),
    1
  )
})

test("purchase without usage history uses its stored received quantity", () => {
  assert.equal(
    getPurchaseReceivedQuantity({ quantity: 10, receivedQuantity: 3, usageQty: 0 }),
    3
  )
})
