import test from "node:test"
import assert from "node:assert/strict"
import { planCentralBatchAllocation, planCentralBatchUndo } from "../lib/central-batch-allocation.ts"

test("central batch allocation uses earliest expiry first and unknown expiry last", () => {
  const allocations = planCentralBatchAllocation(
    [
      { _id: "unknown", batchNumber: "unknown", currentUsageQty: 5, expirationDate: null },
      { _id: "later", batchNumber: "later", currentUsageQty: 5, expirationDate: "2027-03-01" },
      { _id: "sooner", batchNumber: "sooner", currentUsageQty: 2, expirationDate: "2027-01-01" },
    ],
    6,
    1
  )

  assert.deepEqual(
    allocations?.map(({ centralStockBatchId, usageQuantity }) => [centralStockBatchId, usageQuantity]),
    [["sooner", 2], ["later", 4]]
  )
})

test("central batch allocation rejects requests larger than tracked stock", () => {
  assert.equal(
    planCentralBatchAllocation(
      [{ _id: "only", batchNumber: "only", currentUsageQty: 2 }],
      3,
      1
    ),
    null
  )
})

test("central waste undo restores only the not-yet-undone portion of original batches", () => {
  assert.deepEqual(
    planCentralBatchUndo(
      [
        { centralStockBatchId: "first", batchNumber: "first", usageQuantity: 4 },
        { centralStockBatchId: "second", batchNumber: "second", usageQuantity: 5 },
      ],
      3,
      4
    ),
    [
      { centralStockBatchId: "first", batchNumber: "first", usageQuantity: 1 },
      { centralStockBatchId: "second", batchNumber: "second", usageQuantity: 3 },
    ]
  )
})
