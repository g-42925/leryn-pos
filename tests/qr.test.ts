import test from "node:test"
import assert from "node:assert/strict"
import { qrSvg } from "../lib/qr.ts"

test("qrSvg: menghasilkan SVG dengan ukuran modul wajar", () => {
  const svg = qrSvg("http://localhost:3000/order/abcdef0123456789", 6, 4)
  assert.match(svg, /^<svg/)
  assert.match(svg, /<\/svg>$/)
  const viewBox = svg.match(/viewBox="0 0 (\d+) (\d+)"/)
  assert.ok(viewBox, "SVG harus punya viewBox")
  const size = Number(viewBox![1])
  // qrcode-generator: ukuran = modul × cellSize + 2 × margin
  assert.ok(size > 21 * 6, `ukuran ${size} terlalu kecil`)
  assert.equal((size - 2 * 4) % 6, 0, "area modul harus kelipatan cellSize")
})

test("qrSvg: teks berbeda menghasilkan pola berbeda", () => {
  const a = qrSvg("https://example.com/a", 4)
  const b = qrSvg("https://example.com/b", 4)
  assert.notEqual(a, b)
})

test("formatQuantity: menampilkan jumlah dalam satuan yang wajar", async () => {
  const { formatQuantity } = await import("../lib/quantity-format.ts")
  assert.equal(formatQuantity(5000, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }), "5 KG")
  assert.equal(formatQuantity(1500, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }), "1,5 KG")
  assert.equal(formatQuantity(500, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }), "500 G")
  assert.equal(formatQuantity(2, { stockUnit: "PORSI", usageUnit: "PORSI", conversionValue: 1 }), "2 PORSI")
  assert.equal(formatQuantity(0, { stockUnit: "KG", usageUnit: "G", conversionValue: 1000 }), "0 G")
})
