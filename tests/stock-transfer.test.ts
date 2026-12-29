import test from "node:test"
import assert from "node:assert/strict"
import { validateStockTransferReceipt } from "../lib/stock-transfer.ts"

test("stock transfer receipt accepts a partial quantity with a discrepancy note", () => {
  assert.equal(validateStockTransferReceipt(10, 8, false, "2 unit rusak"), null)
})

test("stock transfer receipt rejects quantities above what was sent", () => {
  assert.equal(
    validateStockTransferReceipt(10, 11, false, ""),
    "Jumlah diterima tidak boleh melebihi jumlah yang dikirim."
  )
})

test("stock transfer receipt requires notes for zero and partial receipt", () => {
  assert.equal(
    validateStockTransferReceipt(10, 0, false, ""),
    "Catatan wajib diisi jika jumlah diterima berbeda dari jumlah kirim."
  )
  assert.equal(validateStockTransferReceipt(10, 0, false, "Tidak sampai"), null)
})

test("stock transfer receipt rejects fractions for non-weight items", () => {
  assert.equal(
    validateStockTransferReceipt(10, 2.5, false, "Sebagian rusak"),
    "Jumlah diterima harus berupa bilangan bulat."
  )
  assert.equal(validateStockTransferReceipt(10, 2.5, true, "Sebagian rusak"), null)
})
