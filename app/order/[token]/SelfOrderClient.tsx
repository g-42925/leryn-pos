"use client"

import { useMemo, useState } from "react"
import { Minus, Plus, ShoppingCart, CheckCircle2, Loader2, ArrowLeft, Trash2 } from "lucide-react"
import { submitSelfOrderAction, type SelfOrderMenuItem } from "@/app/actions/self-order"
import { formatQuantity, additionalQuantityLabel } from "@/lib/quantity-format"

interface SelfOrderData {
  tableName: string
  areaName: string
  branchName: string
  shiftOpen: boolean
  items: SelfOrderMenuItem[]
}

const rupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value)

export default function SelfOrderClient({ token, data }: { token: string; data: SelfOrderData }) {
  const [cart, setCart] = useState<Record<string, number>>({})
  const [activeCategory, setActiveCategory] = useState<string>("all")
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [notes, setNotes] = useState("")
  const [showCart, setShowCart] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState<{ orderNumber: string; totalAmount: number } | null>(null)

  const categories = useMemo(() => {
    const set = new Map<string, string>()
    data.items.forEach((item) => set.set(item.categoryId, item.categoryName))
    return Array.from(set.entries())
  }, [data.items])

  const visibleItems = useMemo(
    () => (activeCategory === "all" ? data.items : data.items.filter((i) => i.categoryId === activeCategory)),
    [activeCategory, data.items]
  )

  const menuById = useMemo(() => new Map(data.items.map((i) => [i.id, i])), [data.items])

  const lineKey = (menuId: string, toppings: { name: string; quantity: number }[]) =>
    `${menuId}::${toppings
      .map((t) => `${t.name}~${t.quantity}`)
      .sort()
      .join("|")}`

  const cartLines = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([key, qty]) => {
      const [id, toppingPart] = key.split("::")
      const toppings = (toppingPart ? toppingPart.split("|") : []).map((part) => {
        const idx = part.lastIndexOf("~")
        return idx >= 0
          ? { name: part.slice(0, idx), quantity: Number(part.slice(idx + 1)) || 1 }
          : { name: part, quantity: 1 }
      })
      const item = menuById.get(id)
      if (!item) return null
      const toppingTotal = toppings.reduce((sum, t) => {
        const add = item.additionals.find((a) => a.name === t.name)
        return sum + (add ? add.price * t.quantity : 0)
      }, 0)
      return { key, item, qty, toppings, unitPrice: item.price + toppingTotal }
    })
    .filter((line): line is NonNullable<typeof line> => !!line)

  const total = cartLines.reduce((sum, line) => sum + line.unitPrice * line.qty, 0)

  const changeQty = (key: string, delta: number) => {
    setCart((prev) => {
      const next = { ...prev }
      const qty = (next[key] || 0) + delta
      if (qty <= 0) delete next[key]
      else next[key] = Math.min(qty, 99)
      return next
    })
  }

  const [toppingItem, setToppingItem] = useState<SelfOrderMenuItem | null>(null)
  const modalOpen = showCart || toppingItem !== null
  const [selectedToppings, setSelectedToppings] = useState<Record<string, number>>({})

  const menuQty = (id: string) =>
    cartLines.reduce((sum, line) => sum + (line!.item.id === id ? line!.qty : 0), 0)

  const addItem = (item: SelfOrderMenuItem) => {
    if (item.additionals.length > 0) {
      setSelectedToppings({})
      setToppingItem(item)
    } else {
      changeQty(lineKey(item.id, []), 1)
    }
  }

  const removeItem = (id: string) => {
    const keys = cartLines.filter((line) => line!.item.id === id).map((line) => line!.key)
    if (keys.length === 0) return
    changeQty(keys[keys.length - 1], -1)
  }

  const submit = async () => {
    setError("")
    if (cartLines.length === 0) {
      setError("Pilih minimal satu menu.")
      return
    }
    setSubmitting(true)
    try {
      const result = await submitSelfOrderAction(token, {
        customerName,
        customerPhone,
        notes,
        items: cartLines.map((line) => ({
          menuId: line!.item.id,
          quantity: line!.qty,
          additionals: line!.toppings.map((t) => ({ name: t.name, quantity: t.quantity })),
        })),
      })
      if (!result.success) {
        setError(result.message)
        return
      }
      setDone(result.data)
    } catch (err) {
      setError((err as Error).message || "Gagal mengirim pesanan.")
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-8 text-center shadow-lg">
          <CheckCircle2 className="mx-auto mb-4 h-16 w-16 text-emerald-500" />
          <h1 className="text-xl font-extrabold text-slate-900">Pesanan diterima</h1>
          <p className="mt-2 text-sm text-slate-500">
            Meja {data.tableName} · Nomor pesanan <span className="font-bold text-slate-800">#{done.orderNumber}</span>
          </p>
          <p className="mt-4 text-2xl font-extrabold text-teal-600">{rupiah(done.totalAmount)}</p>
          <p className="mt-2 text-xs text-slate-400">
            Bayar di kasir setelah selesai makan. Pesanan langsung diteruskan ke dapur.
          </p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-28">
      <header className={`sticky top-0 z-20 bg-white border-b border-slate-200 px-4 py-4 ${modalOpen ? "invisible" : ""}`}>
        <p className="text-[11px] font-bold uppercase tracking-wider text-teal-800">{data.branchName}</p>
        <h1 className="text-lg font-extrabold text-slate-900">
          Meja {data.tableName} {data.areaName ? <span className="font-medium text-slate-600">· {data.areaName}</span> : null}
        </h1>
        {!data.shiftOpen && (
          <p className="mt-1 rounded-lg border border-amber-300 bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900">
            Restoran belum membuka pesanan. Silakan panggil pelayan.
          </p>
        )}
      </header>

      <div className="flex gap-2 overflow-x-auto bg-slate-50 px-4 py-3 shadow-[0_1px_0_0_theme(colors.slate.200)]">
        <button
          onClick={() => setActiveCategory("all")}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
            activeCategory === "all" ? "bg-teal-600 text-white" : "bg-white text-slate-600 shadow-sm"
          }`}
        >
          Semua
        </button>
        {categories.map(([id, name]) => (
          <button
            key={id}
            onClick={() => setActiveCategory(id)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
              activeCategory === id ? "bg-teal-600 text-white" : "bg-white text-slate-600 shadow-sm"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <section className={`grid gap-3 px-4 py-2 sm:grid-cols-2 ${modalOpen ? "invisible" : ""}`}>
        {visibleItems.map((item) => {
          const qty = menuQty(item.id)
          return (
            <article
              key={item.id}
              className={`flex flex-col justify-between rounded-2xl bg-white p-4 shadow-sm ${item.isAvailable ? "" : "opacity-50"}`}
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{item.categoryName}</p>
                <h2 className="text-sm font-bold text-slate-900">{item.name}</h2>
                <p className="mt-1 text-sm font-extrabold text-teal-600">{rupiah(item.price)}</p>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-400">
                  {item.isAvailable ? "Tersedia" : "Habis"}
                </span>
                {item.isAvailable && (
                  <div className="flex items-center gap-2">
                    {qty > 0 && (
                      <>
                        <button
                          onClick={() => removeItem(item.id)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 text-slate-600 active:bg-slate-100"
                          aria-label={`Kurangi ${item.name}`}
                        >
                          <Minus size={18} />
                        </button>
                        <span className="w-5 text-center text-sm font-bold">{qty}</span>
                      </>
                    )}
                    <button
                      onClick={() => addItem(item)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-teal-600 text-white active:bg-teal-700"
                      aria-label={`Tambah ${item.name}`}
                    >
                      <Plus size={18} />
                    </button>
                  </div>
                )}
              </div>
              {item.isAvailable && item.additionals.length > 0 && (
                <p className="mt-2 text-[11px] font-medium text-teal-700">
                  Tersedia: {item.additionals.map((a) => `${a.name} (+${rupiah(a.price)})`).join(", ")}
                </p>
              )}
            </article>
          )
        })}
      </section>

      {cartLines.length > 0 && !showCart && (
        <div className={`sticky bottom-0 z-30 mt-6 border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl ${modalOpen ? "invisible" : ""}`}>
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-slate-600">{cartLines.reduce((s, l) => s + l.qty, 0)} item</p>
              <p className="text-lg font-extrabold text-slate-900">{rupiah(total)}</p>
            </div>
            <button
              onClick={() => setShowCart(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-700"
            >
              <ShoppingCart size={18} /> Lihat pesanan
            </button>
          </div>
        </div>
      )}

      {toppingItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl">
            <h2 className="text-lg font-extrabold text-slate-900">{toppingItem.name}</h2>
            <p className="mt-1 text-xs text-slate-500">Pilih topping tambahan (opsional)</p>
            <ul className="mt-4 space-y-2">
              {toppingItem.additionals.map((add) => {
                const qty = selectedToppings[add.name] || 0
                const checked = qty > 0
                const max = Math.min(99, Math.max(0, Math.floor(add.availableQty ?? 99)))
                const soldOut = max <= 0
                return (
                  <li key={add.name}>
                    <div
                      className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm transition-colors ${
                        checked ? "border-teal-600 bg-teal-50" : "border-slate-200"
                      }`}
                    >
                      <label
                        className={`flex flex-1 items-center gap-3 font-semibold text-slate-800 ${
                          soldOut ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={soldOut}
                          onChange={() => {
                            if (soldOut) return
                            setSelectedToppings((prev) => {
                              const next = { ...prev }
                              if (next[add.name]) delete next[add.name]
                              else next[add.name] = 1
                              return next
                            })
                          }}
                          className="h-4 w-4 accent-teal-600"
                        />
                        <span className="flex flex-col">
                          <span>{add.name}</span>
                          <span className={`text-xs font-normal ${soldOut ? "text-red-500" : "text-slate-500"}`}>
                            {soldOut ? "Stok habis" : `Sisa stok ${formatQuantity(add.availableQty ?? max, add)}`}
                          </span>
                        </span>
                      </label>
                      {checked && (
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Kurangi jumlah ${add.name}`}
                            onClick={() =>
                              setSelectedToppings((prev) => ({ ...prev, [add.name]: Math.max(1, (prev[add.name] || 1) - 1) }))
                            }
                            disabled={qty <= 1}
                            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40"
                          >
                            −
                          </button>
                          <span className="min-w-14 text-center font-bold text-slate-800">
                            {formatQuantity(qty, add)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Tambah jumlah ${add.name}`}
                            onClick={() =>
                              setSelectedToppings((prev) => ({
                                ...prev,
                                [add.name]: Math.min(max, (prev[add.name] || 1) + 1),
                              }))
                            }
                            disabled={qty >= max}
                            className="flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40"
                          >
                            +
                          </button>
                        </span>
                      )}
                      <span className="font-bold text-teal-700">+{rupiah(add.price)}</span>
                    </div>
                  </li>
                )
              })}
            </ul>
            <button
              onClick={() => {
                changeQty(
                  lineKey(
                    toppingItem.id,
                    Object.entries(selectedToppings).map(([name, quantity]) => ({ name, quantity }))
                  ),
                  1
                )
                setToppingItem(null)
              }}
              className="mt-5 w-full rounded-xl bg-teal-600 py-3.5 text-sm font-bold text-white hover:bg-teal-700"
            >
              Tambahkan ke pesanan
            </button>
          </div>
        </div>
      )}

      {showCart && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-6">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl">
            <button onClick={() => setShowCart(false)} className="mb-2 inline-flex items-center gap-1 text-xs font-bold text-slate-500">
              <ArrowLeft size={14} /> Kembali ke menu
            </button>
            <h2 className="text-lg font-extrabold text-slate-900">Pesanan meja {data.tableName}</h2>

            <ul className="mt-4 space-y-3">
              {cartLines.map((line) => (
                <li key={line!.key} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{line!.item.name}</p>
                    {line!.toppings.length > 0 && (
                      <p className="text-xs text-teal-700">+ {line!.toppings.map((t) => { const add = line!.item.additionals.find((a) => a.name === t.name); return [t.name, additionalQuantityLabel(add ? { ...add, ...t } : t)].filter(Boolean).join(" ") }).join(", ")}</p>
                    )}
                    <p className="text-xs text-slate-500">{rupiah(line!.unitPrice)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => changeQty(line!.key, -1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200" aria-label="Kurangi">
                      <Minus size={14} />
                    </button>
                    <span className="w-5 text-center text-sm font-bold">{line!.qty}</span>
                    <button onClick={() => changeQty(line!.key, 1)} className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200" aria-label="Tambah">
                      <Plus size={14} />
                    </button>
                    <button onClick={() => setCart((p) => { const n = { ...p }; delete n[line!.key]; return n })} className="ml-1 text-slate-300 hover:text-red-500" aria-label="Hapus">
                      <Trash2 size={16} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4 space-y-3">
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama (opsional)"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-teal-500 focus:outline-none"
              />
              <input
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="No. HP (opsional, untuk poin loyalitas)"
                inputMode="tel"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-teal-500 focus:outline-none"
              />
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Catatan untuk dapur (opsional)"
                rows={2}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm focus:border-teal-500 focus:outline-none"
              />
            </div>

            {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">{error}</p>}

            <div className="mt-4 flex items-center justify-between">
              <span className="text-sm text-slate-500">Total</span>
              <span className="text-xl font-extrabold text-slate-900">{rupiah(total)}</span>
            </div>

            <button
              onClick={submit}
              disabled={submitting || !data.shiftOpen}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3.5 text-sm font-bold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? <Loader2 size={18} className="animate-spin" /> : null}
              Kirim pesanan ke dapur
            </button>
            <p className="mt-2 text-center text-[11px] text-slate-400">
              Pembayaran dilakukan di kasir. Harga final dihitung ulang termasuk pajak & service.
            </p>
          </div>
        </div>
      )}
    </main>
  )
}
