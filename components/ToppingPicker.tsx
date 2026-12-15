"use client"

import { useState } from "react"
import { X } from "lucide-react"

export interface Topping {
  menuId: string
  name: string
  price: number
}

interface ToppingPickerProps {
  menuName: string
  toppings: Topping[]
  onConfirm: (selected: Topping[]) => void
  onClose: () => void
}

export function ToppingPicker({ menuName, toppings, onConfirm, onClose }: ToppingPickerProps) {
  const [selected, setSelected] = useState<string[]>([])

  const toggle = (name: string) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]
    )
  }

  const chosen = toppings.filter((t) => selected.includes(t.name))
  const extra = chosen.reduce((sum, t) => sum + t.price, 0)

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-gray-100 px-5 py-4">
          <div>
            <h3 className="font-bold text-gray-800">Tambahan untuk {menuName}</h3>
            <p className="mt-0.5 text-xs text-gray-500">Pilih topping (opsional)</p>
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
          {toppings.map((topping) => (
            <label
              key={topping.name}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-xl px-1 py-2.5 hover:bg-gray-50"
            >
              <span className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={selected.includes(topping.name)}
                  onChange={() => toggle(topping.name)}
                  className="h-4 w-4 rounded border-gray-300 accent-teal-600"
                />
                <span className="text-sm font-medium text-gray-700">{topping.name}</span>
              </span>
              <span className="text-sm font-semibold text-teal-600">
                +Rp {topping.price.toLocaleString("id-ID")}
              </span>
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-gray-100 px-5 py-4">
          <span className="text-sm text-gray-500">
            Tambahan: <span className="font-semibold text-gray-800">Rp {extra.toLocaleString("id-ID")}</span>
          </span>
          <button
            onClick={() => onConfirm(chosen)}
            className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-teal-700"
          >
            Tambahkan
          </button>
        </div>
      </div>
    </div>
  )
}
