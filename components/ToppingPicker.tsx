"use client"

import { useState } from "react"
import { Minus, Plus, X } from "lucide-react"
import { formatQuantity } from "@/lib/quantity-format"

export interface Topping {
  menuId: string
  name: string
  price: number
  quantity?: number
  availableQty?: number
  usageUnit?: string
  stockUnit?: string
  conversionValue?: number
}

interface ToppingPickerProps {
  menuName: string
  toppings: Topping[]
  initial?: Topping[]
  confirmLabel?: string
  note?: string
  onConfirm: (selected: Topping[]) => void
  onClose: () => void
}

export function ToppingPicker({ menuName, toppings, initial = [], confirmLabel = "Tambahkan", note, onConfirm, onClose }: ToppingPickerProps) {
  const [selected, setSelected] = useState<Record<string, number>>(() => {
    const start: Record<string, number> = {}
    for (const add of initial) {
      const option = toppings.find((t) => t.name === add.name)
      if (!option) continue
      const max = Math.min(99, Math.max(0, Math.floor(option.availableQty ?? 99)))
      if (max <= 0) continue
      start[add.name] = Math.min(max, Math.max(1, Math.floor(Number(add.quantity) || 1)))
    }
    return start
  })

  const maxQtyFor = (topping: Topping) =>
    Math.min(99, Math.max(0, Math.floor(topping.availableQty ?? 99)))

  const toggle = (topping: Topping) => {
    if (maxQtyFor(topping) <= 0) return
    setSelected((prev) => {
      const next = { ...prev }
      if (next[topping.name]) delete next[topping.name]
      else next[topping.name] = 1
      return next
    })
  }

  const setQty = (topping: Topping, qty: number) => {
    const max = maxQtyFor(topping)
    if (max <= 0) return
    setSelected((prev) => ({ ...prev, [topping.name]: Math.min(max, Math.max(1, qty)) }))
  }

  const chosen = toppings
    .filter((t) => selected[t.name])
    .map((t) => ({ ...t, quantity: selected[t.name] }))
  const extra = chosen.reduce((sum, t) => sum + t.price * (t.quantity || 1), 0)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-800">Tambahan untuk {menuName}</h3>
            <p className="mt-0.5 text-xs text-gray-600">Pilih topping (opsional)</p>
            {note && <p className="mt-1 text-xs font-medium text-teal-700">{note}</p>}
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup pilihan tambahan"
            className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto px-5 py-3">
          {toppings.map((topping) => {
            const qty = selected[topping.name]
            const max = maxQtyFor(topping)
            const soldOut = max <= 0
            return (
              <div
                key={topping.name}
                className="flex items-center justify-between gap-3 rounded-xl px-1 py-2"
              >
                <label
                  className={`flex flex-1 items-center gap-3 ${soldOut ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(qty)}
                    disabled={soldOut}
                    onChange={() => toggle(topping)}
                    className="h-4 w-4 rounded border-gray-300 accent-teal-600"
                  />
                  <span className="flex flex-col">
                    <span className="text-sm font-medium text-gray-900">{topping.name}</span>
                    <span className={`text-xs ${soldOut ? "text-red-600" : "text-gray-600"}`}>
                      {soldOut ? "Stok habis" : `Sisa stok ${formatQuantity(topping.availableQty ?? max, topping)}`}
                    </span>
                  </span>
                </label>
                {qty ? (
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Kurangi jumlah ${topping.name}`}
                      onClick={() => setQty(topping, qty - 1)}
                      disabled={qty <= 1}
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="min-w-14 text-center text-sm font-bold text-gray-800" aria-live="polite">
                      {formatQuantity(qty, topping)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Tambah jumlah ${topping.name}`}
                      onClick={() => setQty(topping, qty + 1)}
                      disabled={qty >= max}
                      className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-40"
                    >
                      <Plus size={12} />
                    </button>
                  </span>
                ) : null}
                <span className="w-24 text-right text-sm font-semibold text-teal-700">
                  +Rp {topping.price.toLocaleString("id-ID")}
                </span>
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-4">
          <span className="text-sm text-gray-600">
            Tambahan: <span className="font-semibold text-gray-800">Rp {extra.toLocaleString("id-ID")}</span>
          </span>
          <button
            onClick={() => onConfirm(chosen)}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-teal-700"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
