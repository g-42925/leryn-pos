import test from "node:test"
import assert from "node:assert/strict"
import {
  computeEarnedPoints,
  pointsToRupiah,
  maxRedeemablePoints,
  tierForPoints,
  DEFAULT_RUPIAH_PER_POINT,
  DEFAULT_POINT_VALUE,
} from "../lib/loyalty.ts"

test("computeEarnedPoints: 1 poin per Rp10.000", () => {
  assert.equal(computeEarnedPoints(0), 0)
  assert.equal(computeEarnedPoints(-5000), 0)
  assert.equal(computeEarnedPoints(9_999), 0)
  assert.equal(computeEarnedPoints(10_000), 1)
  assert.equal(computeEarnedPoints(25_000), 2)
  assert.equal(computeEarnedPoints(1_000_000), 100)
})

test("computeEarnedPoints: konfigurasi rupiah per poin", () => {
  assert.equal(computeEarnedPoints(50_000, 5_000), 10)
  assert.equal(computeEarnedPoints(50_000, 0), 0)
  assert.equal(DEFAULT_RUPIAH_PER_POINT, 10_000)
})

test("pointsToRupiah: nilai tukar poin", () => {
  assert.equal(pointsToRupiah(0), 0)
  assert.equal(pointsToRupiah(10), 1_000)
  assert.equal(pointsToRupiah(10, 250), 2_500)
  assert.equal(pointsToRupiah(-10), 0)
  assert.equal(DEFAULT_POINT_VALUE, 100)
})

test("maxRedeemablePoints: dibatasi saldo dan nilai pesanan", () => {
  assert.equal(maxRedeemablePoints(100, 5_000), 50) // 5000 / 100
  assert.equal(maxRedeemablePoints(10, 50_000), 10) // saldo jadi batas
  assert.equal(maxRedeemablePoints(0, 50_000), 0)
  assert.equal(maxRedeemablePoints(100, 0), 0)
  assert.equal(maxRedeemablePoints(-5, 10_000), 0)
})

test("tierForPoints: ambang tier", () => {
  assert.equal(tierForPoints(0), "Bronze")
  assert.equal(tierForPoints(499), "Bronze")
  assert.equal(tierForPoints(500), "Silver")
  assert.equal(tierForPoints(1_999), "Silver")
  assert.equal(tierForPoints(2_000), "Gold")
  assert.equal(tierForPoints(5_000), "Platinum")
})

test("computeTotals: menu taxIncluded tidak menambah pajak ke total", async () => {
  const { computeTotals } = await import("../lib/pricing.ts")
  const taxes = [{ name: "PPN", percentage: 11 }, { name: "pbjt", percentage: 50 }]
  const svc = [{ name: "biaya layanan", percentage: 5 }]

  const inclusive = computeTotals({
    items: [{ price: 30_000, quantity: 1, taxIncluded: true, taxes: [] }],
    taxes,
    serviceCharges: svc,
  })
  // 30.000 sudah termasuk pajak: total hanya bertambah biaya layanan,
  // tanpa pajak apa pun (tidak ada pajak atas biaya layanan juga).
  assert.equal(inclusive.grandTotal, 30_000 + 1_500)
  assert.equal(inclusive.taxes.length, 0)
  assert.equal(inclusive.serviceCharges[0].amount, 1_500)
  assert.equal(inclusive.exclusiveSubtotal, 0)

  const exclusive = computeTotals({
    items: [{ price: 30_000, quantity: 1, taxIncluded: false }],
    taxes,
    serviceCharges: svc,
  })
  assert.equal(exclusive.grandTotal, 30_000 + 1_500 + Math.round(0.11 * 31_500) + Math.round(0.5 * 31_500))
})

test("item dengan taxes kosong tidak kena pajak global (regresi PPN/PBJT pada bayar sebagian)", async () => {
  const { computeTotals } = await import("../lib/pricing.ts")
  const totals = computeTotals({
    items: [{ price: 19000, quantity: 2, taxes: [] }],
    taxes: [
      { name: "PPN", percentage: 11 },
      { name: "pbjt", percentage: 9.29 },
    ],
  })
  assert.equal(totals.taxes.length, 0)
  assert.equal(totals.grandTotal, 38000)
})

test("skema item order menyimpan snapshot taxes per item", async () => {
  const { readFileSync } = await import("node:fs")
  const source = readFileSync(new URL("../model/order.js", import.meta.url), "utf8")
  const start = source.indexOf("OrderItemSchema")
  const end = source.indexOf("PaymentTransactionSchema")
  const itemSchemaSource = source.slice(start, end)
  assert.match(itemSchemaSource, /\btaxes:\s*\{/, "item order harus punya field taxes agar tidak terbuang Mongoose")
})

// --- Keranjang edit draft (lib/draft-cart.ts) ---
import {
  addLineToCart,
  applyAdditionalEditToCart,
  cartFromOrderItems,
  draftLineKey,
} from "../lib/draft-cart.ts"

const draftMenu = { _id: "m1", name: "Kopi Susu", price: 18_000 }
const susu5 = { name: "Susu", price: 1_000, quantity: 5, usageUnit: "ml", stockUnit: "L", conversionValue: 1000 }
const gula1 = { name: "Gula", price: 500, quantity: 1, usageUnit: "g", stockUnit: "kg", conversionValue: 1000 }

test("draft cart: ubah tambahan mengganti baris yang sama, bukan menggandakan item", () => {
  const cart = addLineToCart([], draftMenu, 1, [susu5])
  assert.equal(cart.length, 1)
  const edited = applyAdditionalEditToCart(cart, cart[0].key, [susu5, gula1])
  assert.equal(edited.length, 1)
  assert.equal(edited[0].key, cart[0].key)
  assert.equal(edited[0].quantity, 1)
  assert.deepEqual(edited[0].additionals.map((a: any) => a.name).sort(), ["Gula", "Susu"])
  assert.equal(edited[0].additionals.find((a: any) => a.name === "Susu").quantity, 5)
  assert.equal(edited[0].additionals.find((a: any) => a.name === "Susu").price, 5_000)
})

test("draft cart: ubah tambahan menjadi sama dengan baris lain menggabung quantity", () => {
  let cart = addLineToCart([], draftMenu, 1, [susu5])
  cart = addLineToCart(cart, draftMenu, 1, [gula1])
  assert.equal(cart.length, 2)
  const merged = applyAdditionalEditToCart(cart, cart[0].key, [gula1])
  assert.equal(merged.length, 1)
  assert.equal(merged[0].quantity, 2)
  assert.deepEqual(merged[0].additionals.map((a: any) => a.name), ["Gula"])
})

test("draft cart: ubah tambahan pada baris gabungan hanya memisahkan 1 item", () => {
  let cart = addLineToCart([], draftMenu, 1, [susu5])
  cart = addLineToCart(cart, draftMenu, 1, [susu5])
  cart = addLineToCart(cart, draftMenu, 1, [susu5])
  assert.equal(cart.length, 1)
  assert.equal(cart[0].quantity, 3)
  const edited = applyAdditionalEditToCart(cart, cart[0].key, [gula1])
  assert.equal(edited.length, 2)
  assert.equal(edited[0].quantity, 2)
  assert.deepEqual(edited[0].additionals.map((a: any) => a.name), ["Susu"])
  assert.equal(edited[1].quantity, 1)
  assert.deepEqual(edited[1].additionals.map((a: any) => a.name), ["Gula"])
  assert.notEqual(edited[0].key, edited[1].key)
  // Mengubah ke tambahan yang sama tidak memisahkan apa pun.
  const unchanged = applyAdditionalEditToCart(edited, edited[0].key, [susu5])
  assert.equal(unchanged.length, 2)
  assert.equal(unchanged[0].quantity, 2)
})

test("draft cart: baris kembar dari pesanan tetap bisa diedit satu per satu", () => {
  const items = [
    { menuId: "m1", menuName: "Kopi Susu", quantity: 1, price: 18_000, seat: 1, notes: "less sugar", additionals: [] },
    { menuId: "m1", menuName: "Kopi Susu", quantity: 1, price: 18_000, seat: 1, notes: "extra ice", additionals: [] },
  ]
  const cart = cartFromOrderItems(items)
  assert.equal(cart.length, 2)
  assert.notEqual(cart[0].key, cart[1].key)
  const edited = applyAdditionalEditToCart(cart, cart[0].key, [susu5])
  assert.equal(edited.length, 2)
  assert.equal(edited[0].additionals.length, 1)
  assert.equal(edited[1].additionals.length, 0)
  assert.equal(edited[0].notes, "less sugar")
  assert.equal(edited[1].notes, "extra ice")
})

test("draft cart: tambah menu dengan tambahan sama menambah quantity, berbeda menjadi baris baru", () => {
  let cart = addLineToCart([], draftMenu, 1, [susu5])
  cart = addLineToCart(cart, draftMenu, 1, [susu5])
  assert.equal(cart.length, 1)
  assert.equal(cart[0].quantity, 2)
  cart = addLineToCart(cart, draftMenu, 1, [gula1])
  assert.equal(cart.length, 2)
  assert.equal(cart[1].quantity, 1)
  assert.equal(draftLineKey("m1", 1, [susu5]), draftLineKey("m1", 1, [susu5]))
})

test("draft cart: quantity tambahan yang hilang dipulihkan dari price / harga satuan opsi", () => {
  const toppings = [{ name: "Susu", price: 5_000, usageUnit: "ml", stockUnit: "L", conversionValue: 1000 }]
  const legacy = cartFromOrderItems(
    [{ menuId: "m1", menuName: "Kopi Susu", quantity: 1, price: 43_000, seat: 1, additionals: [{ name: "Susu", price: 25_000 }] }],
    toppings
  )
  assert.equal(legacy[0].additionals[0].quantity, 5)
  assert.equal(legacy[0].additionals[0].unitPrice, 5_000)
  assert.equal(legacy[0].additionals[0].usageUnit, "ml")
  assert.equal(legacy[0].key, draftLineKey("m1", 1, [{ name: "Susu", quantity: 5 }]))
})
