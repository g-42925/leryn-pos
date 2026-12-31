import test from "node:test"
import assert from "node:assert/strict"
import { formatQuantity } from "../lib/quantity-format.ts"

test("distribusi batch menampilkan jumlah dalam satuan stok yang wajar", () => {
  assert.equal(
    formatQuantity(10_000, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }),
    "10 KG"
  )
  assert.equal(
    formatQuantity(8_500, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }),
    "8,5 KG"
  )
  assert.equal(
    formatQuantity(500, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }),
    "500 G"
  )
})