"use client"

import { useState } from "react"
import { X, ShoppingCart, Plus, Minus, Search, Users, ChevronLeft } from "lucide-react"
import { createDraftOrderAction } from "@/app/actions/staff-orders"
import { saveOfflineOrder } from "@/lib/offline-sync"
import { ToppingPicker, type Topping } from "@/components/ToppingPicker"
import { additionalQuantityLabel } from "@/lib/quantity-format" 
import { useRouter } from "next/navigation"
import { menuAllowsOrderType } from "@/lib/menu-order-types"

function newClientOrderId() {
  return "offline-" + Date.now() + "-" + Math.random().toString(36).substring(2, 7)
}

interface OrderModalProps {
  table: any;
  area: any;
  menus: any[];
  categories: any[];
  taxes: any[];
  promotions: any[];
  shiftId: string;  // Sudah dipilih di level halaman
  staffId: string;
  branchId: string;
  accountId: string;
  toppings: Topping[];
  onClose: () => void;
  orderType?: "dine-in" | "take-away";
}

export function OrderModal({ table, area, menus, categories, taxes, promotions, shiftId, staffId, branchId, accountId, toppings, onClose, orderType = "dine-in" }: OrderModalProps) {
  const router = useRouter()
  const [pax, setPax] = useState<number | null>(orderType === "take-away" ? 1 : null)
  const [tempPax, setTempPax] = useState<number>(table.capacity || 1)

  const [activeSeat, setActiveSeat] = useState<number>(1)
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all")
  const [searchQuery, setSearchQuery] = useState("")
  const [cart, setCart] = useState<any[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [toppingMenu, setToppingMenu] = useState<any | null>(null)
  const [mobileCartOpen, setMobileCartOpen] = useState(false)

  const toppingsForMenu = (menuId: string): Topping[] =>
    toppings.filter((t) => t.menuId === menuId || !t.menuId)

  const lineKey = (menuId: string, seat: number, names: string[]) =>
    `${menuId}::${seat}::${[...names].sort().join("|")}`

  // -- 1. PAX SELECTION SCREEN --
  if (pax === null) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-2xl w-full max-w-[400px] border border-gray-100">
          <div className="w-16 h-16 bg-teal-50 text-teal-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <Users size={32} />
          </div>
          <h2 className="text-2xl font-black text-gray-800 text-center mb-2">Jumlah Pelanggan</h2>
          <p className="text-gray-500 text-center text-sm mb-8">
            Meja {table.name} • Kapasitas {table.capacity}
          </p>

          <div className="flex items-center justify-center gap-6 mb-8">
            <button
              onClick={() => setTempPax(Math.max(1, tempPax - 1))}
              className="w-14 h-14 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-red-50 hover:text-red-500 hover:border-red-200 transition-all shadow-sm"
            >
              <Minus size={24} />
            </button>
            <span className="text-5xl font-black text-gray-800 w-20 text-center">{tempPax}</span>
            <button
              disabled={tempPax === table.capacity}
              onClick={() => setTempPax(tempPax + 1)}
              className="w-14 h-14 rounded-full bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-600 hover:bg-teal-50 hover:text-teal-600 hover:border-teal-200 transition-all shadow-sm"
            >
              <Plus size={24} />
            </button>
          </div>

          <div className="flex gap-4">
            <button
              onClick={onClose}
              className="flex-1 py-3.5 bg-white border-2 border-gray-200 text-gray-600 font-bold rounded-2xl hover:bg-gray-50 hover:text-gray-800 transition-colors"
            >
              Batal
            </button>
            <button
              onClick={() => setPax(tempPax)}
              className="flex-1 py-3.5 bg-teal-500 text-white font-bold rounded-2xl hover:bg-teal-600 transition-all shadow-lg shadow-teal-500/30"
            >
              Lanjutkan
            </button>
          </div>
        </div>
      </div>
    )
  }

  // -- 2. ORDERING SCREEN --
  const filteredMenus = menus.filter(m => {
    const matchCategory = activeCategoryId === "all" || m.categoryId?._id === activeCategoryId || m.categoryId === activeCategoryId;
    const matchSearch = m.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch && menuAllowsOrderType(m, orderType);
  })

  const addToCart = (menu: any) => {
    const menuToppings = toppingsForMenu(menu._id)
    if (menuToppings.length > 0) {
      setToppingMenu(menu)
      return
    }
    addLine(menu, [])
  }

  const addLine = (menu: any, chosen: Topping[]) => {
    const names = chosen.map((t) => (t.quantity && t.quantity > 1 ? `${t.name}x${t.quantity}` : t.name))
    const extra = chosen.reduce((sum, t) => sum + t.price * (t.quantity || 1), 0)
    setCart(prev => {
      const key = lineKey(menu._id, activeSeat, names)
      const existing = prev.find(item => item.key === key)
      if (existing) {
        return prev.map(item => item.key === key ? { ...item, quantity: item.quantity + 1 } : item)
      }
      return [...prev, {
        key,
        menuId: menu._id,
        menuName: menu.name,
        quantity: 1,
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
        taxIncluded: menu.taxIncluded,
        notes: "",
        discountAmount: 0,
        seat: activeSeat,
      }]
    })
  }

  const updateQuantity = (key: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.key === key) {
        const newQty = item.quantity + delta;
        return newQty > 0 ? { ...item, quantity: newQty } : item;
      }
      return item;
    }))
  }

  const removeItem = (key: string) => {
    setCart(prev => prev.filter(item => item.key !== key))
  }

  const updateNotes = (key: string, notes: string) => {
    setCart(prev => prev.map(item => item.key === key ? { ...item, notes } : item))
  }

  const activeCart = cart.filter(item => item.seat === activeSeat)

  // -- Calculations --
  let baseSubtotal = 0;
  cart.forEach(item => { baseSubtotal += ((item.price + (item.additionals || []).reduce((s: number, a: any) => s + a.price, 0)) * item.quantity); });
  const grandTotal = baseSubtotal;

  const handleSaveDraft = async () => {
    if (cart.length === 0) return;
    setIsSubmitting(true)

    const payload = {
      accountId,
      branchId,
      staffId,
      tableId: table._id,
      tableName: table.name,
      tableAreaId: area._id,
      pax,
      orderType,
      items: cart,
      subtotal: baseSubtotal,
      totalDiscountAmount: 0,
      taxes: [],
      appliedPromotions: [],
      totalAmount: grandTotal,
      shiftId,  // dikirim langsung dari shift yang sudah dipilih di level halaman
    }

    try {
      if (!navigator.onLine) {
        // Mode Offline: Simpan pesanan ke IndexedDB
        const clientOrderId = newClientOrderId()
        await saveOfflineOrder({
          clientOrderId,
          accountId: accountId || area?.accountId || "",
          branchId: branchId || area?.branchId || "",
          staffId: staffId || "offline-staff",
          shiftId,
          tableId: table ? table._id : undefined,
          tableName: table ? table.name : "Take Away",
          tableAreaId: area ? area._id : undefined,
          areaName: area ? area.name : undefined,
          pax: pax || 1,
          orderType,
          status: "draft",
          items: cart.map((c: any) => ({
            menuId: c.menuId,
            name: c.menuName || c.name || "Menu",
            menuName: c.menuName || c.name || "Menu",
            price: c.price,
            additionals: c.additionals || [],
            quantity: c.quantity,
            seat: c.seat || 1,
            notes: c.notes || "",
            paidQuantity: 0,
          })),
          subtotal: baseSubtotal,
          taxAmount: 0,
          discountAmount: 0,
          totalAmount: grandTotal,
        })
        setIsSubmitting(false)
        alert("Mode Offline: Pesanan tersimpan sebagai Draft lokal. Buka halaman Pesanan > Draft untuk mengaktifkannya.")
        onClose()
        return
      }

      const res = await createDraftOrderAction(payload)
      setIsSubmitting(false)

      if (res.success) {
        alert("Pesanan draft berhasil dibuat!")
        onClose()
        router.refresh()
      } else {
        alert("Gagal membuat pesanan: " + res.message)
      }
    } catch (err: any) {
      // Jika terjadi gangguan jaringan saat request ke server
      const clientOrderId = newClientOrderId()
      await saveOfflineOrder({
        clientOrderId,
        accountId: accountId || area?.accountId || "",
        branchId: branchId || area?.branchId || "",
        staffId: staffId || "offline-staff",
        shiftId,
        tableId: table ? table._id : undefined,
        tableName: table ? table.name : "Take Away",
        tableAreaId: area ? area._id : undefined,
        areaName: area ? area.name : undefined,
        pax: pax || 1,
        orderType,
        status: "active",
        items: cart.map((c: any) => ({
          menuId: c.menuId,
          name: c.menuName || c.name || "Menu",
          menuName: c.menuName || c.name || "Menu",
          price: c.price,
          additionals: c.additionals || [],
          quantity: c.quantity,
          seat: c.seat || 1,
          notes: c.notes || "",
          paidQuantity: 0,
        })),
        subtotal: baseSubtotal,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: grandTotal,
      })
      setIsSubmitting(false)
      alert("Koneksi terputus: Pesanan tersimpan sebagai Draft offline. Buka halaman Pesanan > Draft untuk mengaktifkannya.")
      onClose()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-sm">
      {/* Menu Selection (Left Side) */}
      <div className="flex-1 bg-gray-50 flex flex-col h-full">
        <div className="p-4 bg-white border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-gray-800">Pilih Menu</h2>
            <p className="text-sm text-gray-500 truncate">
              {orderType === "take-away" ? "Bungkus / Take Away" : `Meja ${table.name} (${area.name})`} • {pax} Pax
            </p>
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Cari menu..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 transition-all"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="p-4 flex gap-2 overflow-x-auto border-b bg-white scrollbar-hide">
          <button
            onClick={() => setActiveCategoryId("all")}
            className={`px-4 py-2 rounded-full whitespace-nowrap font-bold text-sm transition-all ${activeCategoryId === "all" ? "bg-teal-500 text-white shadow-md shadow-teal-500/20" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
          >
            Semua Menu
          </button>
          {categories.map(cat => (
            <button
              key={cat._id}
              onClick={() => setActiveCategoryId(cat._id)}
              className={`px-4 py-2 rounded-full whitespace-nowrap font-bold text-sm transition-all ${activeCategoryId === cat._id ? "bg-teal-500 text-white shadow-md shadow-teal-500/20" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex-1 p-4 sm:p-6 overflow-auto">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredMenus.map(menu => {
              const soldOut = menu.isAvailable === false
              return (
              <button
                key={menu._id}
                type="button"
                onClick={() => addToCart(menu)}
                disabled={soldOut}
                className={`bg-white p-4 rounded-2xl shadow-sm border text-left transition-all flex flex-col h-full group ${soldOut ? "border-gray-200 opacity-60 cursor-not-allowed" : "border-gray-100 cursor-pointer hover:shadow-md hover:border-teal-200"}`}
              >
                <div className="flex-1">
                  <h3 className={`font-bold transition-colors ${soldOut ? "text-gray-500" : "text-gray-800 group-hover:text-teal-600"}`}>{menu.name}</h3>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2">{menu.categoryId?.name}</p>
                  {toppingsForMenu(menu._id).length > 0 && (
                    <p className="text-[11px] text-teal-600 mt-1">
                      Tambahan: {toppingsForMenu(menu._id).map((t) => t.name).join(", ")}
                    </p>
                  )}
                </div>
                <div className={`mt-4 font-black ${soldOut ? "text-gray-400" : "text-teal-600"}`}>
                  Rp {menu.price.toLocaleString("id-ID")}
                </div>
                {soldOut && (
                  <span className="mt-2 inline-flex w-fit items-center rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-600">
                    Habis
                  </span>
                )}
              </button>
              )
            })}
          </div>
          {filteredMenus.length === 0 && (
            <div className="h-full flex items-center justify-center text-gray-600 font-medium px-4 text-center">
              Tidak ada menu yang ditemukan.
            </div>
          )}
        </div>
      </div>

      {/* Mobile cart trigger */}
      <button
        type="button"
        onClick={() => setMobileCartOpen(true)}
        className={`sm:hidden fixed bottom-4 left-4 right-4 z-30 flex items-center justify-between gap-3 rounded-2xl bg-teal-600 text-white px-4 py-3.5 font-bold shadow-xl shadow-teal-900/30 ${mobileCartOpen ? "hidden" : ""}`}
      >
        <span className="flex items-center gap-2">
          <ShoppingCart size={18} /> Keranjang ({cart.reduce((s, i) => s + i.quantity, 0)})
        </span>
        <span>Rp {Math.round(grandTotal).toLocaleString("id-ID")}</span>
      </button>

      {/* Cart (Right Side) */}
      <div className={`fixed inset-0 z-40 w-full bg-white flex-col shadow-2xl border-l border-gray-200 sm:static sm:z-10 sm:w-[420px] sm:h-full ${mobileCartOpen ? "flex" : "hidden sm:flex"}`}>
        <div className="p-4 border-b flex items-center justify-between bg-teal-500 text-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileCartOpen(false)}
              aria-label="Kembali ke daftar menu"
              className="sm:hidden p-2 -ml-2 hover:bg-white/20 rounded-full transition-colors"
            >
              <ChevronLeft size={20} />
            </button>
            <ShoppingCart size={20} />
            <h2 className="font-bold text-lg">Keranjang</h2>
          </div>
          <button onClick={onClose} aria-label="Tutup" className="p-2 hover:bg-white/20 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Seat Tabs */}
        <div className="p-3 border-b bg-gray-50 flex overflow-x-auto gap-2 scrollbar-hide shrink-0">
          {Array.from({ length: pax }).map((_, i) => {
            const seatNum = i + 1;
            const isActive = activeSeat === seatNum;
            const hasItems = cart.some(item => item.seat === seatNum);
            return (
              <button
                key={seatNum}
                onClick={() => setActiveSeat(seatNum)}
                className={`px-4 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-all flex items-center gap-2 ${
                  isActive ? "bg-teal-500 text-white shadow-md shadow-teal-500/20" : "bg-white text-gray-500 border border-gray-200 hover:bg-gray-100"
                }`}
              >
                Seat {seatNum}
                {hasItems && <span className={`w-2 h-2 rounded-full ${isActive ? "bg-white" : "bg-teal-500"}`} />}
              </button>
            )
          })}
        </div>

        <div className="flex-1 overflow-auto p-4 flex flex-col gap-4 bg-gray-50/50">
          {activeCart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-600 gap-3">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center">
                <ShoppingCart size={24} className="text-gray-300" />
              </div>
              <p className="font-medium text-sm text-center">Belum ada pesanan<br />untuk Seat {activeSeat}</p>
            </div>
          ) : (
            activeCart.map(item => (
              <div key={item.key} className="bg-white p-3 rounded-2xl border border-gray-100 flex flex-col gap-3 shadow-sm hover:border-teal-100 transition-colors">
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
                  <div className="flex items-center gap-1 bg-gray-50 rounded-xl border border-gray-100 p-1">
                    <button aria-label={`Kurangi ${item.menuName}`} onClick={() => item.quantity > 1 ? updateQuantity(item.key, -1) : removeItem(item.key)} className="w-7 h-7 flex items-center justify-center text-gray-500 hover:text-red-500 hover:bg-white rounded-lg transition-colors">
                      <Minus size={14} />
                    </button>
                    <span className="w-6 text-center text-sm font-black text-gray-700">{item.quantity}</span>
                    <button aria-label={`Tambah ${item.menuName}`} onClick={() => updateQuantity(item.key, 1)} className="w-7 h-7 flex items-center justify-center text-gray-500 hover:text-teal-600 hover:bg-white rounded-lg transition-colors">
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Catatan..."
                    className="flex-1 text-xs px-3 py-2 bg-gray-50 border border-gray-100 rounded-xl outline-none focus:bg-white focus:border-teal-500 transition-colors"
                    value={item.notes}
                    onChange={(e) => updateNotes(item.key, e.target.value)}
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="border-t bg-white flex flex-col shrink-0 rounded-tl-3xl shadow-[0_-4px_20px_-10px_rgba(0,0,0,0.1)]">
          <div className="p-4 flex flex-col gap-2 text-sm text-gray-600">
            <div className="flex items-center justify-between font-medium">
              <span>Subtotal Barang</span>
              <span>Rp {baseSubtotal.toLocaleString("id-ID")}</span>
            </div>
            <div className="flex items-center justify-between font-black text-xl text-gray-800 mt-2 pt-2 border-t border-gray-100">
              <span>Grand Total</span>
              <span className="text-teal-600">Rp {Math.round(grandTotal).toLocaleString("id-ID")}</span>
            </div>
          </div>
          <div className="p-4 pt-0">
            <button
              disabled={cart.length === 0 || isSubmitting}
              onClick={handleSaveDraft}
              className="w-full py-3.5 bg-teal-500 hover:bg-teal-600 disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-teal-500/30 disabled:shadow-none"
            >
              {isSubmitting ? "Menyimpan..." : `Simpan ${cart.length} Item`}
            </button>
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
