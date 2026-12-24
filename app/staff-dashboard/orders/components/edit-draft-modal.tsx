"use client"

import { useState } from "react"
import { X, ShoppingCart, Plus, Minus, Search, Users, Edit3, Trash2, ArrowLeft } from "lucide-react"
import { updateDraftOrderAction } from "@/app/actions/staff-orders"
import { ToppingPicker, type Topping } from "@/components/ToppingPicker"
import { additionalQuantityLabel } from "@/lib/quantity-format"
import { useRouter } from "next/navigation"
import { menuAllowsOrderType } from "@/lib/menu-order-types"

interface EditDraftModalProps {
  order: any;
  menus: any[];
  categories: any[];
  toppings?: Topping[];
  onClose: () => void;
}

export function EditDraftModal({ order, menus, categories, toppings = [], onClose }: EditDraftModalProps) {
  const router = useRouter()

  const lineKey = (menuId: string, seat: number, names: string[]) =>
    `${menuId}::${seat}::${[...names].sort().join("|")}`

  const toppingsForMenu = (menuId: string) => toppings.filter((t) => t.menuId === menuId || !t.menuId)

  const buildAdditionals = (chosen: Topping[]) =>
    chosen.map((t) => {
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
    })

  // Inisialisasi cart dari items order yang sudah ada
  const initialCart = (order.items || []).map((item: any) => ({
    key: lineKey(item.menuId, item.seat || 1, (item.additionals || []).map((a: any) => ((a.quantity || 1) > 1 ? `${a.name}x${a.quantity}` : a.name))),
    menuId: item.menuId,
    menuName: item.menuName,
    quantity: item.quantity,
    price: item.price,
    taxIncluded: item.taxIncluded ?? false,
    notes: item.notes || "",
    discountAmount: item.discountAmount || 0,
    seat: item.seat || 1,
    additionals: item.additionals || [],
  }))

  const [pax, setPax] = useState<number>(order.pax || 1)
  const [activeSeat, setActiveSeat] = useState<number>(1)
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [cart, setCart] = useState<any[]>(initialCart)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [toppingMenu, setToppingMenu] = useState<any | null>(null)
  const [editingLineKey, setEditingLineKey] = useState<string | null>(null)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)

  // Filter menus
  const filteredMenus = menus.filter(m => {
    const matchCategory = activeCategoryId === "all" || m.categoryId?._id === activeCategoryId || m.categoryId === activeCategoryId
    const matchSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase())
    return matchCategory && matchSearch && menuAllowsOrderType(m, order.orderType)
  })

  const addToCart = (menu: any) => {
    setEditingLineKey(null)
    if (toppingsForMenu(menu._id).length > 0) {
      setToppingMenu(menu)
      return
    }
    addLine(menu, [])
  }

  const openEditAdditionals = (item: any) => {
    setEditingLineKey(item.key)
    setToppingMenu({ _id: item.menuId, name: item.menuName })
  }

  const pickerToppingsFor = (menu: any): Topping[] => {
    const base = toppingsForMenu(menu._id)
    const editing = editingLineKey ? cart.find((i) => i.key === editingLineKey) : null
    if (!editing) return base
    const current = (editing.additionals || []) as any[]
    const qtyByName = (name: string) =>
      current.filter((a) => a.name === name).reduce((s, a) => s + (Number(a.quantity) || 1), 0)
    const withReturnedStock = base.map((t) => {
      const qty = qtyByName(t.name)
      if (!qty) return t
      return { ...t, availableQty: (t.availableQty ?? 99) + qty }
    })
    const legacy = current
      .filter((a) => !base.some((t) => t.name === a.name))
      .map((a) => ({
        menuId: "",
        name: a.name,
        price: a.unitPrice ?? a.price ?? 0,
        availableQty: 99,
        usageUnit: a.usageUnit,
        stockUnit: a.stockUnit,
        conversionValue: a.conversionValue,
      }))
    return [...withReturnedStock, ...legacy]
  }

  const pickerInitialFor = (menu: any): Topping[] => {
    const editing = editingLineKey ? cart.find((i) => i.key === editingLineKey) : null
    if (!editing) return []
    return (editing.additionals || []).map((a: any) => ({
      menuId: "",
      name: a.name,
      price: a.unitPrice ?? a.price ?? 0,
      quantity: Number(a.quantity) || 1,
    }))
  }

  const applyAdditionalEdit = (key: string, chosen: Topping[]) => {
    const names = chosen.map((t) => (t.quantity && t.quantity > 1 ? `${t.name}x${t.quantity}` : t.name))
    setCart(prev => {
      const line = prev.find((i) => i.key === key)
      if (!line) return prev
      const additionals = buildAdditionals(chosen)
      const newKey = lineKey(line.menuId, line.seat, names)
      const duplicate = newKey !== key ? prev.find((i) => i.key === newKey) : null
      if (duplicate) {
        return prev
          .filter((i) => i.key !== key)
          .map((i) => (i.key === newKey ? { ...i, quantity: i.quantity + line.quantity } : i))
      }
      return prev.map((i) => (i.key === key ? { ...i, key: newKey, additionals } : i))
    })
  }

  const addLine = (menu: any, chosen: Topping[]) => {
    const names = chosen.map((t) => (t.quantity && t.quantity > 1 ? `${t.name}x${t.quantity}` : t.name))
    const key = lineKey(menu._id, activeSeat, names)
    setCart(prev => {
      const existing = prev.find(item => item.key === key)
      if (existing) {
        return prev.map(item =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item
        )
      }
      return [
        ...prev,
        {
          key,
          menuId: menu._id,
          menuName: menu.name,
          quantity: 1,
          price: menu.price,
          taxIncluded: menu.taxIncluded ?? false,
          notes: "",
          discountAmount: 0,
          seat: activeSeat,
          additionals: buildAdditionals(chosen),
        }
      ]
    })
  }

  const updateQuantity = (key: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.key === key) {
        const newQty = item.quantity + delta
        return newQty > 0 ? { ...item, quantity: newQty } : item
      }
      return item
    }))
  }

  const removeItem = (key: string) => {
    setCart(prev => prev.filter(item => item.key !== key))
  }

  const updateNotes = (key: string, notes: string) => {
    setCart(prev => prev.map(item =>
      item.key === key ? { ...item, notes } : item
    ))
  }

  const activeCart = cart.filter(item => item.seat === activeSeat)

  // Hitung total
  let baseSubtotal = 0
  cart.forEach(item => { baseSubtotal += (item.price + (item.additionals || []).reduce((s: number, a: any) => s + a.price, 0)) * item.quantity })
  const grandTotal = baseSubtotal

  const handleSaveEdit = async () => {
    if (cart.length === 0) {
      alert("Tidak dapat menyimpan pesanan kosong. Jika ingin membatalkan, gunakan tombol Batalkan Pesanan.")
      return
    }
    setIsSubmitting(true)

    const res = await updateDraftOrderAction(order._id, {
      items: cart,
      subtotal: baseSubtotal,
      totalDiscountAmount: 0,
      taxes: [],
      appliedPromotions: [],
      totalAmount: grandTotal,
      pax,
    })

    setIsSubmitting(false)

    if (res.success) {
      alert("Pesanan draft berhasil diperbarui!")
      onClose()
      router.refresh()
    } else {
      alert("Gagal memperbarui pesanan: " + res.message)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm">
      {/* Menu Selection (Left Side) */}
      <div className="flex-1 min-w-0 bg-gray-50 flex flex-col h-full">
        {/* Header */}
        <div className="p-3 sm:p-4 bg-white border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shadow-sm">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 shrink-0 bg-amber-100 text-amber-600 rounded-lg flex items-center justify-center">
                <Edit3 size={16} />
              </div>
              <h2 className="text-base sm:text-xl font-bold text-gray-800 truncate">Edit Pesanan Draft</h2>
            </div>
            <p className="text-sm text-gray-500 mt-0.5">
              {order.orderType === "take-away" ? "Take Away" : `Meja ${order.tableName}`}
              {order.orderNumber && ` · #${order.orderNumber}`}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
            {/* Pax adjuster */}
            <div className="flex items-center gap-1.5 sm:gap-2 bg-gray-100 rounded-xl px-2.5 sm:px-3 py-1.5 shrink-0">
              <Users size={16} className="text-gray-500" />
              <span className="text-sm font-semibold text-gray-700">Pax:</span>
              <button
                onClick={() => setPax(Math.max(1, pax - 1))}
                className="w-6 h-6 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-red-50 hover:text-red-500 transition-colors shadow-sm"
              >
                <Minus size={12} />
              </button>
              <span className="w-6 text-center font-bold text-gray-800">{pax}</span>
              <button
                onClick={() => setPax(pax + 1)}
                className="w-6 h-6 rounded-full bg-white border border-gray-200 flex items-center justify-center hover:bg-teal-50 hover:text-teal-600 transition-colors shadow-sm"
              >
                <Plus size={12} />
              </button>
            </div>
            {/* Search */}
            <div className="relative flex-1 min-w-0 sm:flex-none sm:w-56">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="Cari menu..."
                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100 transition-all text-sm"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Category tabs */}
        <div className="p-3 flex gap-2 overflow-x-auto border-b bg-white scrollbar-hide">
          <button
            onClick={() => setActiveCategoryId("all")}
            className={`px-4 py-2 rounded-full whitespace-nowrap font-bold text-sm transition-all ${
              activeCategoryId === "all"
                ? "bg-amber-500 text-white shadow-md shadow-amber-500/20"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            Semua Menu
          </button>
          {categories.map(cat => (
            <button
              key={cat._id}
              onClick={() => setActiveCategoryId(cat._id)}
              className={`px-4 py-2 rounded-full whitespace-nowrap font-bold text-sm transition-all ${
                activeCategoryId === cat._id
                  ? "bg-amber-500 text-white shadow-md shadow-amber-500/20"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        {/* Menu Grid */}
        <div className="flex-1 p-3 sm:p-6 overflow-auto">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
            {filteredMenus.map(menu => {
              const inCart = cart.some(i => i.key.startsWith(`${menu._id}::`) && i.seat === activeSeat)
              return (
                <div
                  key={menu._id}
                  onClick={() => addToCart(menu)}
                  className={`bg-white p-3 sm:p-4 rounded-2xl border cursor-pointer transition-all flex flex-col h-full group shadow-sm ${
                    inCart
                      ? "border-amber-300 shadow-md shadow-amber-100 ring-1 ring-amber-200"
                      : "border-gray-100 hover:shadow-md hover:border-amber-200"
                  }`}
                >
                  <div className="flex-1">
                    <h3 className={`font-bold transition-colors ${inCart ? "text-amber-600" : "text-gray-800 group-hover:text-amber-600"}`}>
                      {menu.name}
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{menu.categoryId?.name}</p>
                    {toppingsForMenu(menu._id).length > 0 && (
                      <p className="text-[11px] text-teal-600 mt-1">
                        Tambahan: {toppingsForMenu(menu._id).map((t) => t.name).join(", ")}
                      </p>
                    )}
                  </div>
                  <div className="mt-4 font-black text-teal-600">
                    Rp {menu.price.toLocaleString("id-ID")}
                  </div>
                </div>
              )
            })}
          </div>
          {filteredMenus.length === 0 && (
            <div className="h-full flex items-center justify-center text-gray-400 font-medium">
              Tidak ada menu yang ditemukan.
            </div>
          )}
        </div>

        {/* Mobile cart bar */}
        <div className="sm:hidden shrink-0 p-3 bg-white border-t border-gray-200 flex items-center gap-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
          <div className="flex-1 min-w-0">
            <p className="text-xs text-gray-500">{cart.reduce((acc, i) => acc + i.quantity, 0)} item</p>
            <p className="font-black text-teal-600 truncate">Rp {grandTotal.toLocaleString("id-ID")}</p>
          </div>
          <button
            onClick={() => setMobileCartOpen(true)}
            className="px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-white font-bold text-sm flex items-center gap-2 shrink-0"
          >
            <ShoppingCart size={16} />
            Lihat Keranjang
          </button>
        </div>
      </div>

      {/* Cart (Right Side) */}
      <div className={`fixed inset-0 z-30 sm:static sm:z-10 sm:w-[420px] bg-white h-full flex-col shadow-2xl border-l border-gray-200 ${mobileCartOpen ? "flex" : "hidden sm:flex"}`}>
        {/* Cart Header */}
        <div className="p-3 sm:p-4 border-b flex items-center justify-between gap-2 bg-amber-500 text-white">
          <div className="flex items-center gap-2">
            <button onClick={() => setMobileCartOpen(false)} className="sm:hidden p-1.5 hover:bg-white/20 rounded-full transition-colors" aria-label="Kembali ke menu">
              <ArrowLeft size={20} />
            </button>
            <ShoppingCart size={20} />
            <h2 className="font-bold text-lg">Keranjang Edit</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Seat Tabs */}
        <div className="p-3 border-b bg-gray-50 flex overflow-x-auto gap-2 scrollbar-hide shrink-0">
          {Array.from({ length: pax }).map((_, i) => {
            const seatNum = i + 1
            const isActiveSeat = activeSeat === seatNum
            const hasItems = cart.some(item => item.seat === seatNum)
            return (
              <button
                key={seatNum}
                onClick={() => setActiveSeat(seatNum)}
                className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all flex items-center gap-2 ${
                  isActiveSeat
                    ? "bg-amber-500 text-white shadow-md shadow-amber-500/20"
                    : "bg-white text-gray-500 border border-gray-200 hover:bg-gray-100"
                }`}
              >
                Seat {seatNum}
                {hasItems && <span className={`w-2 h-2 rounded-full ${isActiveSeat ? "bg-white" : "bg-amber-500"}`} />}
              </button>
            )
          })}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-auto p-4 flex flex-col gap-4 bg-gray-50/50">
          {activeCart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-3">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center">
                <ShoppingCart size={24} className="text-gray-300" />
              </div>
              <p className="font-medium text-sm text-center">Belum ada pesanan<br />untuk Seat {activeSeat}</p>
            </div>
          ) : (
            activeCart.map(item => (
              <div key={item.key} className="bg-white p-3 rounded-2xl border border-gray-100 flex flex-col gap-3 shadow-sm hover:border-amber-100 transition-colors">
                <div className="flex items-start justify-between">
                  <div className="flex-1 pr-2">
                    <h4 className="font-bold text-sm text-gray-800">{item.menuName}</h4>
                    {(item.additionals?.length ?? 0) > 0 && (
                      <p className="text-xs text-gray-500 mt-0.5">
                        + {item.additionals.map((a: any) => [a.name, additionalQuantityLabel(a)].filter(Boolean).join(" ")).join(", ")}
                      </p>
                    )}
                    <p className="text-xs text-teal-600 font-bold mt-0.5">
                      Rp {(item.price + (item.additionals || []).reduce((s: number, a: any) => s + a.price, 0)).toLocaleString("id-ID")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1 bg-gray-50 rounded-xl border border-gray-100 p-1">
                      <button
                        aria-label={`Kurangi ${item.menuName}`}
                        onClick={() => item.quantity > 1 ? updateQuantity(item.key, -1) : removeItem(item.key)}
                        className="w-7 h-7 flex items-center justify-center text-gray-500 hover:text-red-500 hover:bg-white rounded-lg transition-colors"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="w-6 text-center text-sm font-black text-gray-700">{item.quantity}</span>
                      <button
                        aria-label={`Tambah ${item.menuName}`}
                        onClick={() => updateQuantity(item.key, 1)}
                        className="w-7 h-7 flex items-center justify-center text-gray-500 hover:text-amber-600 hover:bg-white rounded-lg transition-colors"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                    <button
                      aria-label={`Hapus ${item.menuName}`}
                      onClick={() => removeItem(item.key)}
                      className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Catatan..."
                    aria-label={`Catatan ${item.menuName}`}
                    className="flex-1 min-w-0 text-xs px-3 py-2 bg-gray-50 border border-gray-100 rounded-xl outline-none focus:bg-white focus:border-amber-400 transition-colors"
                    value={item.notes}
                    onChange={(e) => updateNotes(item.key, e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={`${(item.additionals?.length ?? 0) > 0 ? "Ubah" : "Tambah"} tambahan ${item.menuName}`}
                    onClick={() => openEditAdditionals(item)}
                    className="shrink-0 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 text-teal-700 text-xs font-semibold hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 transition-colors"
                  >
                    {(item.additionals?.length ?? 0) > 0 ? "Ubah tambahan" : "Tambah tambahan"}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Summary */}
        <div className="border-t bg-white flex flex-col shrink-0 rounded-tl-3xl shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.1)]">
          <div className="p-4 flex flex-col gap-2 text-sm text-gray-600">
            <div className="flex items-center justify-between font-medium">
              <span>Total Item</span>
              <span>{cart.reduce((acc, i) => acc + i.quantity, 0)} item</span>
            </div>
            <div className="flex items-center justify-between font-black text-xl text-gray-800 mt-2 pt-2 border-t border-gray-100">
              <span>Grand Total</span>
              <span className="text-teal-600">Rp {Math.round(grandTotal).toLocaleString("id-ID")}</span>
            </div>
          </div>
          <div className="p-4 pt-0 flex flex-col gap-2">
            <button
              disabled={cart.length === 0 || isSubmitting}
              onClick={handleSaveEdit}
              className="w-full py-3.5 bg-amber-500 hover:bg-amber-600 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 disabled:shadow-none"
            >
              {isSubmitting ? "Menyimpan..." : `Simpan Perubahan (${cart.length} Item)`}
            </button>
            <button
              onClick={onClose}
              className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-2xl font-semibold transition-colors text-sm"
            >
              Batal
            </button>
          </div>
        </div>
      </div>

      {toppingMenu && (
        <ToppingPicker
          key={editingLineKey ?? `new-${toppingMenu._id}`}
          menuName={toppingMenu.name}
          toppings={pickerToppingsFor(toppingMenu)}
          initial={pickerInitialFor(toppingMenu)}
          confirmLabel={editingLineKey ? "Simpan" : "Tambahkan"}
          onClose={() => {
            setToppingMenu(null)
            setEditingLineKey(null)
          }}
          onConfirm={(chosen) => {
            if (editingLineKey) applyAdditionalEdit(editingLineKey, chosen)
            else addLine(toppingMenu, chosen)
            setToppingMenu(null)
            setEditingLineKey(null)
          }}
        />
      )}
    </div>
  )
}
