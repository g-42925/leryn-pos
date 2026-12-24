"use client"

import { useState } from "react"
import { X, Plus, Minus, Search, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { addItemsToActiveOrderAction, getActiveOrderForTableAction } from "@/app/actions/staff-orders"
import { ToppingPicker, type Topping } from "@/components/ToppingPicker"
import { additionalQuantityLabel } from "@/lib/quantity-format"
import { menuAllowsOrderType } from "@/lib/menu-order-types"

interface AddItemsModalProps {
  table: any
  menus: any[]
  categories: any[]
  toppings: Topping[]
  onClose: () => void
}

export function AddItemsModal({ table, menus, categories, toppings, onClose }: AddItemsModalProps) {
  const router = useRouter()
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [cart, setCart] = useState<any[]>([])
  const [seat, setSeat] = useState<number>(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toppingMenu, setToppingMenu] = useState<any | null>(null)

  const toppingsForMenu = (menuId: string) => toppings.filter((t) => t.menuId === menuId || !t.menuId)

  const lineKey = (menuId: string, names: string[]) =>
    `${menuId}::${[...names].sort().join("|")}`

  const filteredMenus = menus.filter((menu) => {
    const matchCategory =
      activeCategoryId === "all" || menu.menuCategoryId?._id === activeCategoryId || menu.menuCategoryId === activeCategoryId
    const matchSearch = menu.name.toLowerCase().includes(searchQuery.toLowerCase())
    return matchCategory && matchSearch && menu.isAvailable !== false && menuAllowsOrderType(menu, "dine-in")
  })

  const addToCart = (menu: any) => {
    if (toppingsForMenu(menu._id).length > 0) {
      setToppingMenu(menu)
      return
    }
    addLine(menu, [])
  }

  const addLine = (menu: any, chosen: Topping[]) => {
    const names = chosen.map((t) => (t.quantity && t.quantity > 1 ? `${t.name}x${t.quantity}` : t.name))
    const key = lineKey(menu._id, names)
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key)
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        )
      }
      return [
        ...prev,
        {
          key,
          menuId: menu._id,
          name: menu.name,
          price: menu.price,
          additionals: chosen.map((t) => {
            const qty = t.quantity || 1
            return {
              name: t.name,
              price: t.price * qty,
              unitPrice: t.price,
              quantity: qty,
              usageUnit: t.usageUnit,
              stockUnit: t.stockUnit,
              conversionValue: t.conversionValue,
            }
          }),
          quantity: 1,
          notes: "",
        },
      ]
    })
  }

  const updateQuantity = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    )
  }

  const total = cart.reduce(
    (sum, item) =>
      sum + (item.price + (item.additionals || []).reduce((s: number, a: any) => s + a.price, 0)) * item.quantity,
    0
  )

  const handleSubmit = async () => {
    if (cart.length === 0) return
    setIsSubmitting(true)
    setError(null)
    try {
      const activeOrder = await getActiveOrderForTableAction(table._id)
      if (!activeOrder.success || !activeOrder.data) {
        setError("Pesanan aktif untuk meja ini belum ada. Buat pesanan baru dari peta meja.")
        setIsSubmitting(false)
        return
      }

      const res = await addItemsToActiveOrderAction(
        (activeOrder.data as any)._id,
        cart.map((item) => ({
          menuId: item.menuId,
          additionals: item.additionals || [],
          quantity: item.quantity,
          notes: item.notes,
        })),
        seat
      )
      if (!res.success) {
        setError(res.message)
        setIsSubmitting(false)
        return
      }
      router.refresh()
      onClose()
    } catch (err: any) {
      setError(err.message)
      setIsSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden border border-gray-100">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-xl font-black text-gray-800">Tambah Pesanan - {table.name}</h2>
            <p className="text-xs text-gray-500">Pesanan susulan akan ditambahkan ke tagihan meja ini</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 text-gray-500">
            <X size={20} />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="flex-1 flex flex-col min-h-0 border-r border-gray-100">
            <div className="p-4 flex gap-2 border-b border-gray-100">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari menu..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
              </div>
            </div>

            <div className="px-4 py-2 flex gap-2 overflow-x-auto border-b border-gray-100">
              <button
                onClick={() => setActiveCategoryId("all")}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${activeCategoryId === "all" ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-600"}`}
              >
                Semua
              </button>
              {categories.map((category: any) => (
                <button
                  key={category._id}
                  onClick={() => setActiveCategoryId(category._id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap ${activeCategoryId === category._id ? "bg-teal-600 text-white" : "bg-gray-100 text-gray-600"}`}
                >
                  {category.name}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-2 lg:grid-cols-3 gap-3 content-start">
              {filteredMenus.map((menu) => (
                <button
                  key={menu._id}
                  onClick={() => addToCart(menu)}
                  className="text-left p-3 rounded-2xl border border-gray-100 hover:border-teal-300 hover:shadow-sm transition-all bg-white"
                >
                  <p className="font-bold text-sm text-gray-800 line-clamp-2">{menu.name}</p>
                  <p className="text-teal-600 font-black text-sm mt-1">
                    Rp {Number(menu.price).toLocaleString("id-ID")}
                  </p>
                  {toppingsForMenu(menu._id).length > 0 && (
                    <p className="text-[11px] text-teal-600 mt-1">
                      Tambahan: {toppingsForMenu(menu._id).map((t) => t.name).join(", ")}
                    </p>
                  )}
                </button>
              ))}
              {filteredMenus.length === 0 && (
                <p className="col-span-full text-center text-sm text-gray-600 py-10">Menu tidak ditemukan</p>
              )}
            </div>
          </div>

          <div className="w-80 flex flex-col min-h-0 bg-gray-50">
            <div className="p-4 border-b border-gray-100">
              <label className="text-xs font-bold text-gray-500 uppercase">Seat tujuan</label>
              <input
                type="number"
                min={1}
                value={seat}
                onChange={(e) => setSeat(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-gray-200 text-sm"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {cart.length === 0 && (
                <p className="text-sm text-gray-600 text-center py-10">Belum ada item</p>
              )}
              {cart.map((item) => (
                <div key={item.key} className="bg-white rounded-xl p-3 border border-gray-100">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <p className="text-sm font-bold text-gray-800">{item.name}</p>
                      {(item.additionals?.length ?? 0) > 0 && (
                        <p className="text-xs text-gray-500">
                          + {item.additionals.map((a: any) => [a.name, additionalQuantityLabel(a)].filter(Boolean).join(" ")).join(", ")}
                        </p>
                      )}
                    </div>
                    <button aria-label={`Hapus ${item.name}`} onClick={() => updateQuantity(item.key, -item.quantity)} className="text-gray-400">
                      <X size={14} />
                    </button>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-2">
                      <button
                        aria-label={`Kurangi ${item.name}`}
                        onClick={() => updateQuantity(item.key, -1)}
                        className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-sm font-bold w-6 text-center">{item.quantity}</span>
                      <button
                        aria-label={`Tambah ${item.name}`}
                        onClick={() => updateQuantity(item.key, 1)}
                        className="w-7 h-7 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <span className="text-sm font-black text-gray-800">
                      Rp {((item.price + (item.additionals || []).reduce((s: number, a: any) => s + a.price, 0)) * item.quantity).toLocaleString("id-ID")}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 border-t border-gray-100 bg-white">
              {error && <p className="text-xs text-red-600 mb-2">{error}</p>}
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm text-gray-500">Subtotal item baru</span>
                <span className="text-lg font-black text-gray-800">Rp {total.toLocaleString("id-ID")}</span>
              </div>
              <button
                disabled={cart.length === 0 || isSubmitting}
                onClick={handleSubmit}
                className="w-full py-3 rounded-xl bg-teal-600 text-white font-bold text-sm disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                Tambah ke Pesanan
              </button>
            </div>
          </div>
        </div>
      </div>

      {toppingMenu && (
        <ToppingPicker
          menuName={toppingMenu.name}
          toppings={toppingsForMenu(toppingMenu._id)}
          onClose={() => setToppingMenu(null)}
          onConfirm={(chosen) => {
            addLine(toppingMenu, chosen)
            setToppingMenu(null)
          }}
        />
      )}
    </div>
  )
}
