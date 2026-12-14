import test from "node:test"
import assert from "node:assert/strict"
import {
  wrapText,
  twoColumn,
  buildEscPos,
  renderKitchenTicket,
  stationForItem,
  ESC,
  GS,
} from "../lib/escpos.ts"

test("wrapText: memecah teks panjang pada lebar kertas", () => {
  const lines = wrapText("Nasi goreng spesial dengan telur dan ayam", 20)
  for (const line of lines) assert.ok(line.length <= 20, `baris terlalu panjang: ${line}`)
  assert.equal(lines.join(" "), "Nasi goreng spesial dengan telur dan ayam")
})

test("wrapText: satu kata lebih panjang dari lebar dipotong", () => {
  const lines = wrapText("A".repeat(50), 20)
  assert.equal(lines.length, 3)
  assert.ok(lines.every((l) => l.length <= 20))
})

test("twoColumn: rata kanan pada lebar tetap", () => {
  const line = twoColumn("Subtotal", "25.000", 42)
  assert.equal(line.length, 42)
  assert.ok(line.endsWith("25.000"))
  assert.ok(line.startsWith("Subtotal"))
})

test("buildEscPos: diawali init lalu diakhiri potong kertas", () => {
  const bytes = buildEscPos([
    { type: "text", text: "Halo", align: "center", bold: true },
    { type: "separator" },
  ])
  assert.equal(bytes[0], ESC)
  assert.equal(bytes[1], 0x40)
  const tail = Array.from(bytes.slice(-3))
  assert.deepEqual(tail, [GS, 0x56, 0x00])
  const text = new TextDecoder("latin1").decode(bytes)
  assert.match(text, /Halo/)
})

test("renderKitchenTicket: memuat nomor order, meja, dan item", () => {
  const lines = renderKitchenTicket({
    orderNumber: "007",
    tableName: "M1",
    items: [
      { menuName: "Nasi Goreng", quantity: 2, notes: "pedas" },
      { menuName: "Es Teh", quantity: 1 },
    ],
  })
  const text = lines
    .filter((l): l is Extract<typeof l, { type: "text" }> => l.type === "text")
    .map((l) => l.text)
    .join("\n")
  assert.match(text, /#007/)
  assert.match(text, /Meja: M1/)
  assert.match(text, /2x Nasi Goreng/)
  assert.match(text, /pedas/)
  assert.match(text, /1x Es Teh/)
})

test("stationForItem: minuman ke bar, makanan ke dapur", () => {
  assert.equal(stationForItem("Nasi Goreng"), "kitchen")
  assert.equal(stationForItem("Es Teh Manis"), "bar")
  assert.equal(stationForItem("Kopi Susu"), "bar")
  assert.equal(stationForItem("Steak", "Minuman"), "bar")
  assert.equal(stationForItem("Air Mineral", "", "kitchen"), "kitchen")
})
