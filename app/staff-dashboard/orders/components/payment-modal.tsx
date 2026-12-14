"use client"

import { useState, useEffect, useCallback, useMemo } from "react"
import { useRouter } from "next/navigation"
import {
  X, CreditCard, CheckCircle2, Circle, Loader2, BadgeCheck,
  AlertCircle, Banknote, QrCode, Smartphone,
  ChevronRight, ArrowLeft, Wallet, Plus, Minus, Armchair, ShoppingBasket, Printer
} from "lucide-react"
import { processCashPaymentAction, recordNonCashPaymentToShiftAction, updateOrderCheckoutAction } from "@/app/actions/process-payment"
import { recordOfflinePayment } from "@/lib/offline-sync" 
import { getPromotionsAction } from "@/app/actions/manage-promotion"
import { getTaxesAction } from "@/app/actions/manage-tax"

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

type SplitMode = "seat" | "item" | null

type Step =
  | "review_order"
  | "select_scope"     // pilih: bayar semua / split seat / split item
  | "select_seats"     // khusus split seat
  | "select_items"     // khusus split item
  | "select_method"
  | "cash_input"

interface PaymentModalProps {
  order: any
  onClose: () => void
}

declare global { interface Window { snap: any } }

export function PaymentModal({ order, onClose }: PaymentModalProps) {
  const router = useRouter()

  const isReviewable = order.status === "active" && navigator.onLine && !order.isOffline && !String(order._id).startsWith("offline-")
  const [step, setStep] = useState<Step>(isReviewable ? "review_order" : "select_scope")
  const [splitMode, setSplitMode] = useState<SplitMode>(null)
  const [selectedSeats, setSelectedSeats] = useState<number[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [snapReady, setSnapReady] = useState(false)

  // Review step
  const [promotions, setPromotions] = useState<any[]>([])
  const [itemDiscounts, setItemDiscounts] = useState<{ menuId: string; seat: number; discountAmount: number }[]>([])
  const [selectedPromoId, setSelectedPromoId] = useState<string>(order.appliedPromotions?.[0]?.promotionId || "")
  const [isFetchingData, setIsFetchingData] = useState(false)
  const [activeOrder, setActiveOrder] = useState(order)

  // Cash flow
  const [cashTendered, setCashTendered] = useState<number | "">("")
  const [cashSuccess, setCashSuccess] = useState<{ change: number; isCompleted: boolean } | null>(null)

  // Non-cash manual (transfer/debit) — butuh nomor referensi untuk jejak audit
  const [manualMethod, setManualMethod] = useState("transfer")
  const [manualRef, setManualRef] = useState("")

  // Split item selection state
  const [selectedItemsState, setSelectedItemsState] = useState<
    { menuId: string; seat: number; maxQty: number; selectedQty: number }[]
  >([])

  // ── Derived values ──────────────────────────────────────────────────────
  const seatPayments: any[] = activeOrder.seatPayments || []
  const unpaidSeats = seatPayments.filter((sp) => sp.status === "unpaid")
  const paidSeats = seatPayments.filter((sp) => sp.status === "paid")

  const previouslyPaidAmount = useMemo(
    () => (activeOrder.payments || []).reduce((acc: number, p: any) => acc + p.amount, 0),
    [activeOrder]
  )
  const totalUnpaid = activeOrder.totalAmount - previouslyPaidAmount

  const seatSelectedTotal = useMemo(
    () => seatPayments
      .filter((sp) => selectedSeats.includes(sp.seatNo))
      .reduce((acc, sp) => acc + (sp.subtotal - (sp.paidAmount || 0)), 0),
    [seatPayments, selectedSeats]
  )

  const unpaidItemsList = useMemo(() =>
    activeOrder.items
      .map((i: any) => ({
        menuId: i.menuId,
        menuName: i.menuName,
        seat: i.seat || 1,
        price: i.price,
        quantity: i.quantity,
        paidQuantity: i.paidQuantity || 0,
        unpaidQty: i.quantity - (i.paidQuantity || 0),
        discountAmount: i.discountAmount || 0,
        additionals: i.additionals || [],
      }))
      .filter((i: any) => i.unpaidQty > 0),
    [activeOrder]
  )

  const itemSelectedTotal = useMemo(() => {
    let selectedRaw = 0
    let totalRaw = 0
    let allRemainingSelected = true

    activeOrder.items.forEach((i: any) => {
      const addTotal = (i.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
      const unitNet = (i.price + addTotal) - ((i.discountAmount || 0) / i.quantity)
      totalRaw += unitNet * i.quantity
    })

    selectedItemsState.forEach((sel) => {
      if (sel.selectedQty < sel.maxQty) allRemainingSelected = false
      if (sel.selectedQty > 0) {
        const oi = activeOrder.items.find((i: any) => i.menuId === sel.menuId && (i.seat || 1) === sel.seat)
        if (oi) {
          const addTotal = (oi.additionals || []).reduce((a: number, x: any) => a + x.price, 0)
          const unitNet = (oi.price + addTotal) - ((oi.discountAmount || 0) / oi.quantity)
          selectedRaw += unitNet * sel.selectedQty
        }
      }
    })

    if (allRemainingSelected && selectedItemsState.length > 0) return totalUnpaid
    const proportion = totalRaw > 0 ? selectedRaw / totalRaw : 0
    return Math.round(activeOrder.totalAmount * proportion)
  }, [activeOrder, selectedItemsState, totalUnpaid])

  const currentBillAmount = useMemo(() => {
    if (splitMode === "seat") return seatSelectedTotal
    if (splitMode === "item") return itemSelectedTotal
    return totalUnpaid
  }, [splitMode, seatSelectedTotal, itemSelectedTotal, totalUnpaid])

  const numSelectedItems = selectedItemsState.reduce((acc, s) => acc + s.selectedQty, 0)
  const cashChange = cashTendered !== "" && Number(cashTendered) >= currentBillAmount
    ? Number(cashTendered) - currentBillAmount : 0

  // ── Init item selections when entering select_items step ────────────────
  useEffect(() => {
    if (step === "select_items" && selectedItemsState.length === 0) {
      setSelectedItemsState(
        unpaidItemsList.map((i: any) => ({
          menuId: i.menuId, seat: i.seat, maxQty: i.unpaidQty, selectedQty: 0,
        }))
      )
    }
  }, [step])

  // ── Load Midtrans Snap (hanya jika online dan internet tersedia) ────────
  useEffect(() => {
    if (window.snap) { setSnapReady(true); return }
    if (!navigator.onLine) {
      // Sedang offline, tidak perlu load snap dan jangan set error merah
      return
    }
    const isProduction = process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true"
    const s = document.createElement("script")
    s.src = isProduction
      ? "https://app.midtrans.com/snap/snap.js"
      : "https://app.sandbox.midtrans.com/snap/snap.js"
    s.dataset.clientKey = process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || ""
    s.onload = () => setSnapReady(true)
    s.onerror = () => {
      // Jangan timbulkan pesan error yang memblokir kasir tunai
      console.warn("Midtrans Snap tidak dapat dimuat (mode offline atau jaringan dibatasi).")
    }
    document.body.appendChild(s)
  }, [])

  // ── Load promos and taxes ──────────────────────────────────────────────
  useEffect(() => {
    if (activeOrder.status !== "active") return
    const load = async () => {
      setIsFetchingData(true)
      try {
        const [promoRes, taxRes] = await Promise.all([
          getPromotionsAction(activeOrder.accountId, activeOrder.branchId),
          getTaxesAction(activeOrder.accountId),
        ])
        if (promoRes.success) setPromotions(promoRes.data)
        setItemDiscounts(
          activeOrder.items.map((item: any) => ({
            menuId: item.menuId, seat: item.seat || 1, discountAmount: item.discountAmount || 0,
          }))
        )
      } finally { setIsFetchingData(false) }
    }
    load()
  }, [activeOrder.status, activeOrder.accountId, activeOrder.branchId])

  // ── Navigation ────────────────────────────────────────────────────────
  const goBack = () => {
    setError(null)
    if (step === "cash_input") { setStep("select_method"); return }
    if (step === "select_method") {
      if (splitMode === "seat") setStep("select_seats")
      else if (splitMode === "item") setStep("select_items")
      else setStep("select_scope")
      return
    }
    if (step === "select_seats" || step === "select_items") {
      setStep("select_scope"); setSelectedSeats([]); setSelectedItemsState([])
      return
    }
    if (step === "select_scope" && isReviewable) { setStep("review_order"); return }
  }
  const canGoBack = step !== "review_order" && !(step === "select_scope" && !isReviewable)

  // ── Seat helpers ────────────────────────────────────────────────────
  const toggleSeat = (seatNo: number) =>
    setSelectedSeats((prev) => prev.includes(seatNo) ? prev.filter((s) => s !== seatNo) : [...prev, seatNo])
  const selectAllUnpaidSeats = () => setSelectedSeats(unpaidSeats.map((sp) => sp.seatNo))

  // ── Item helpers ────────────────────────────────────────────────────
  const updateSelectedQty = (menuId: string, seat: number, delta: number) => {
    setSelectedItemsState((prev) =>
      prev.map((item) => {
        if (item.menuId !== menuId || item.seat !== seat) return item
        const newQty = item.selectedQty + delta
        if (newQty >= 0 && newQty <= item.maxQty) return { ...item, selectedQty: newQty }
        return item
      })
    )
  }
  const selectAllItems = () => setSelectedItemsState((prev) => prev.map((i) => ({ ...i, selectedQty: i.maxQty })))

  // ── Build target payload ────────────────────────────────────────────
  const buildTarget = () => {
    if (splitMode === "seat") return selectedSeats
    if (splitMode === "item") return selectedItemsState.filter((i) => i.selectedQty > 0).map((i) => ({
      menuId: i.menuId, seat: i.seat, quantity: i.selectedQty,
    }))
    return "all" as const
  }

  // ── Cash payment ───────────────────────────────────────────────────
  const handleCashPayment = async () => {
    if (cashTendered === "" || Number(cashTendered) <= 0) { setError("Jumlah pembayaran tidak valid."); return }
    setIsLoading(true); setError(null)

    // Jika sedang offline atau order adalah order lokal
    if (!navigator.onLine || activeOrder.isOffline || (activeOrder._id && String(activeOrder._id).startsWith("offline-"))) {
      try {
        const tendered = Number(cashTendered)
        const due = currentBillAmount || activeOrder.totalAmount || 0
        const change = Math.max(0, tendered - due)
        
        await recordOfflinePayment({
          clientPaymentId: "pay-" + Date.now() + "-" + Math.random().toString(36).substring(2, 6),
          clientOrderId: activeOrder.clientOrderId || activeOrder._id,
          serverOrderId: activeOrder.serverOrderId || (activeOrder.isOffline ? undefined : activeOrder._id),
          method: "cash",
          target: buildTarget() as any,
          amountPaid: tendered,
          change: change,
        })

        setIsLoading(false)
        setCashSuccess({ change, isCompleted: true })
        return
      } catch (err: any) {
        setIsLoading(false)
        setError("Gagal menyimpan pembayaran offline: " + err.message)
        return
      }
    }

    try {
      const res = await processCashPaymentAction(activeOrder._id, buildTarget() as any, Number(cashTendered))
      setIsLoading(false)
      if (res.success) {
        const data = "data" in res ? res.data : undefined
        setCashSuccess({ change: data?.change ?? 0, isCompleted: data?.isCompleted ?? false })
      } else setError(res.message || "Pembayaran gagal.")
    } catch (err: any) {
      // Fallback jika koneksi putus tiba-tiba
      const tendered = Number(cashTendered)
      const due = currentBillAmount || activeOrder.totalAmount || 0
      const change = Math.max(0, tendered - due)
      await recordOfflinePayment({
        clientPaymentId: "pay-" + Date.now() + "-" + Math.random().toString(36).substring(2, 6),
        clientOrderId: activeOrder.clientOrderId || activeOrder._id,
        serverOrderId: activeOrder._id,
        method: "cash",
        target: buildTarget() as any,
        amountPaid: tendered,
        change: change,
      })
      setIsLoading(false)
      setCashSuccess({ change, isCompleted: true })
    }
  }

  // ── Non-cash (Midtrans) ─────────────────────────────────────────────
  const processMidtrans = useCallback(async () => {
    if (!snapReady) { setError("Midtrans Snap belum siap."); return }
    setIsLoading(true); setError(null)
    try {
      const res = await fetch("/api/midtrans/create-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: activeOrder._id, amount: currentBillAmount }),
      })
      const data = await res.json()
      if (!data.success || !data.token) throw new Error(data.message || "Gagal membuat token")
      setIsLoading(false)

      window.snap.pay(data.token, {
        onSuccess: async () => {
          // referenceId = order_id Midtrans supaya webhook tidak mencatat pembayaran yang sama dua kali
          const res = await recordNonCashPaymentToShiftAction(
            activeOrder._id,
            currentBillAmount,
            "qris",
            buildTarget() as any,
            `midtrans:${data.midtransOrderId}`
          )
          if (!res.success) {
            setError(res.message || "Pembayaran diterima, tetapi gagal dicatat ke shift.")
            setIsLoading(false)
            return
          }
          onClose(); setTimeout(() => router.refresh(), 300)
        },
        onPending: () => { onClose(); setTimeout(() => router.refresh(), 500) },
        onError: (err: any) => setError("Pembayaran gagal: " + (err?.message || "Unknown error")),
        onClose: () => {},
      })
    } catch (err: any) {
      setIsLoading(false); setError(err.message || "Terjadi kesalahan")
    }
  }, [snapReady, activeOrder._id, currentBillAmount, buildTarget, onClose, router])

  const forceCompleteMidtrans = async () => {
    setIsLoading(true); setError(null)
    try {
      const res = await recordNonCashPaymentToShiftAction(
        activeOrder._id,
        currentBillAmount,
        "qris",
        buildTarget() as any,
        `dev-force:${activeOrder._id}`
      )
      if (!res.success) {
        setError(res.message || "Force complete gagal.")
        setIsLoading(false)
        return
      }
      onClose(); setTimeout(() => router.refresh(), 300)
    } catch (err: any) {
      setError(err?.message || "Force complete gagal")
      setIsLoading(false)
    }
  }

  const recordManualNonCash = async () => {
    if (!manualRef.trim()) { setError("Nomor referensi wajib diisi."); return }
    setIsLoading(true); setError(null)
    try {
      const res = await recordNonCashPaymentToShiftAction(
        activeOrder._id,
        currentBillAmount,
        manualMethod,
        buildTarget() as any,
        manualRef.trim()
      )
      if (!res.success) {
        setError(res.message || "Gagal mencatat pembayaran.")
        setIsLoading(false)
        return
      }
      onClose(); setTimeout(() => router.refresh(), 300)
    } catch (err: any) {
      setError(err?.message || "Gagal mencatat pembayaran.")
      setIsLoading(false)
    }
  }

  // ── Cash success ───────────────────────────────────────────────────
  if (cashSuccess) {
    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
        <div className="relative bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-8 text-white text-center">
            <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 size={36} className="text-white" />
            </div>
            <h2 className="text-2xl font-extrabold mb-1">
              {cashSuccess.isCompleted ? "Pembayaran Berhasil!" : "Pembayaran Sebagian Berhasil"}
            </h2>
            <p className="text-emerald-100 text-sm">Tunai · {fmt(Number(cashTendered))}</p>
          </div>
          <div className="p-6 space-y-4">
            <div className="bg-slate-50 rounded-2xl p-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Total Dibayar</span>
                <span className="font-bold">{fmt(currentBillAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Uang Diterima</span>
                <span className="font-bold text-emerald-600">{fmt(Number(cashTendered))}</span>
              </div>
              {Number(cashTendered) > currentBillAmount && (
                <div className="flex justify-between border-t border-slate-200 pt-3">
                  <span className="font-bold text-lg">Kembalian</span>
                  <span className="font-black text-2xl text-teal-600">{fmt(cashSuccess.change)}</span>
                </div>
              )}
            </div>
            {cashSuccess.isCompleted && (
              <div className="flex items-center gap-2 text-emerald-700 bg-emerald-50 p-3 rounded-xl text-sm font-medium border border-emerald-100">
                <BadgeCheck size={16} />Pesanan selesai. Meja telah dibebaskan.
              </div>
            )}
            <button
              onClick={() => window.open(`/staff-dashboard/print/receipt/${activeOrder._id}`, "_blank", "width=380,height=650")}
              className="w-full py-3 border-2 border-slate-200 text-slate-700 font-bold rounded-2xl hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
            >
              <Printer size={18} /> Cetak Struk Pelanggan
            </button>
            <button
              onClick={() => { onClose(); if (navigator.onLine) { router.refresh(); } }}
              className="w-full py-4 bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold rounded-2xl shadow-lg"
            >Tutup</button>
          </div>
        </div>
      </div>
    )
  }

  // ── Main Modal ─────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="bg-gradient-to-br from-teal-500 to-emerald-600 p-5 text-white">
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              {canGoBack && (
                <button onClick={goBack} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
                  <ArrowLeft size={16} />
                </button>
              )}
              <CreditCard size={20} />
              <h2 className="font-extrabold text-lg">Proses Pembayaran</h2>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
              <X size={16} />
            </button>
          </div>
          <p className="text-teal-100 text-sm pl-1">
            Meja <span className="font-bold text-white">{activeOrder.tableName || "Take Away"}</span>
            {" · "}<span className="font-mono">#{activeOrder.orderNumber ? activeOrder.orderNumber : activeOrder._id.slice(-6).toUpperCase()}</span>
          </p>
          <div className="mt-3 bg-white/15 rounded-2xl p-3 flex items-center justify-between">
            <div>
              <p className="text-teal-100 text-xs font-medium uppercase tracking-wide">
                {splitMode === "seat" && step === "select_seats" ? "Seat Terpilih" :
                  splitMode === "item" && step === "select_items" ? "Item Terpilih" : "Total Belum Bayar"}
              </p>
              <p className="text-white font-black text-2xl">{fmt(totalUnpaid)}</p>
            </div>
            <div className="text-right text-xs text-teal-100 space-y-0.5">
              {paidSeats.length > 0 && (
                <div><BadgeCheck size={12} className="inline mr-1" />{paidSeats.length} seat lunas</div>
              )}
              {previouslyPaidAmount > 0 && (
                <div>{fmt(previouslyPaidAmount)} sudah dibayar</div>
              )}
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 max-h-[65vh] overflow-y-auto space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2 text-red-700 text-sm">
              <AlertCircle size={16} className="shrink-0 mt-0.5" /><span>{error}</span>
            </div>
          )}

          {/* ── REVIEW ORDER ─────────────────────────────────────────── */}
          {step === "review_order" && (
            <div className="space-y-4">
              <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Review Pesanan & Diskon</p>
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                {activeOrder.items.map((item: any, idx: number) => {
                  const currentDiscount = itemDiscounts.find(d => d.menuId === item.menuId && d.seat === (item.seat || 1))?.discountAmount || 0
                  const itemTotal = ((item.price + (item.additionals?.reduce((a: number, x: any) => a + x.price, 0) || 0)) * item.quantity)
                  return (
                    <div key={`${item.menuId}-${item.seat || 1}-${idx}`} className="bg-white border border-gray-100 p-3 rounded-xl shadow-sm">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="font-bold text-sm text-gray-800">{item.quantity}x {item.menuName}</p>
                          <p className="text-xs text-gray-500 mt-0.5">Seat {item.seat || 1} {item.taxIncluded && <span className="text-teal-600 font-semibold">(Taxable)</span>}</p>
                        </div>
                        <p className="font-semibold text-sm text-gray-700">{fmt(itemTotal)}</p>
                      </div>
                      <div className="mt-2 flex items-center justify-between bg-rose-50 px-2 py-1.5 rounded-lg">
                        <span className="text-xs font-bold text-rose-600">Diskon (Rp)</span>
                        <input
                          type="number" placeholder="0"
                          className="w-24 text-right text-xs bg-white border border-rose-200 rounded px-2 py-1 outline-none text-rose-700 font-bold"
                          value={currentDiscount || ""}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 0
                            setItemDiscounts(prev => {
                              const i = prev.findIndex(d => d.menuId === item.menuId && d.seat === (item.seat || 1))
                              const newArr = [...prev]
                              if (i >= 0) newArr[i].discountAmount = val
                              else newArr.push({ menuId: item.menuId, seat: item.seat || 1, discountAmount: val })
                              return newArr
                            })
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
              {promotions.length > 0 && (
                <div className="border-t pt-4">
                  <label className="text-xs font-bold text-gray-500 mb-1 block">Promo Global (Opsional)</label>
                  <select
                    className="w-full text-sm bg-purple-50 text-purple-700 font-bold px-3 py-2 rounded-xl outline-none border border-purple-100"
                    value={selectedPromoId} onChange={(e) => setSelectedPromoId(e.target.value)}
                  >
                    <option value="">-- Tidak Pakai Promo --</option>
                    {promotions.map((p: any) => <option key={p._id} value={p._id}>{p.name}</option>)}
                  </select>
                </div>
              )}
              <button
                onClick={async () => {
                  if (!navigator.onLine || activeOrder.isOffline || String(activeOrder._id).startsWith("offline-")) {
                    // Mode offline: langsung lanjut ke pemilihan tagihan tanpa server action
                    setStep("select_scope")
                    return
                  }
                  setIsLoading(true); setError(null)
                  try {
                    const res = await updateOrderCheckoutAction(activeOrder._id, itemDiscounts, selectedPromoId)
                    setIsLoading(false)
                    if (res.success) { setActiveOrder(res.data); setStep("select_scope") }
                    else setError("Gagal memperbarui tagihan: " + res.message)
                  } catch (e: any) {
                    setIsLoading(false)
                    setStep("select_scope")
                  }
                }}
                disabled={isLoading || isFetchingData}
                className="w-full py-3.5 bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-bold rounded-2xl shadow-lg flex items-center justify-center gap-2"
              >
                {isLoading ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={18} />}
                {isLoading ? "Menyimpan..." : "Konfirmasi & Lanjut Pembayaran"}
              </button>
            </div>
          )}

          {/* ── SELECT SCOPE ──────────────────────────────────────────── */}
          {step === "select_scope" && (
            <div className="space-y-3">
              <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Pilih Metode Tagihan</p>

              {/* Bayar Semua */}
              <button
                onClick={() => { setSplitMode(null); setStep("select_method") }}
                disabled={totalUnpaid <= 0}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-teal-50 hover:border-teal-400 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-xl bg-teal-500 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-teal-500/30">
                  <Banknote size={22} />
                </div>
                <div className="text-left flex-1">
                  <p className="font-bold text-slate-900">Bayar Semua</p>
                  <p className="text-slate-500 text-sm">Lunasi seluruh tagihan sekaligus</p>
                </div>
                <p className="font-black text-teal-600 text-lg">{fmt(totalUnpaid)}</p>
              </button>

              {/* Split per Seat */}
              <button
                onClick={() => { setSplitMode("seat"); setSelectedSeats([]); setStep("select_seats") }}
                disabled={unpaidSeats.length <= 1}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-purple-50 hover:border-purple-400 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-xl bg-purple-500 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-purple-500/30">
                  <Armchair size={22} />
                </div>
                <div className="text-left flex-1">
                  <p className="font-bold text-slate-900">Split Bill per Seat</p>
                  <p className="text-slate-500 text-sm">Bayar per-kursi secara terpisah</p>
                </div>
                <div className="text-right">
                  <p className="font-black text-purple-600 text-lg">{unpaidSeats.length}</p>
                  <p className="text-xs text-slate-400">seat tersedia</p>
                </div>
              </button>

              {/* Split per Item */}
              <button
                onClick={() => { setSplitMode("item"); setSelectedItemsState([]); setStep("select_items") }}
                disabled={unpaidItemsList.length === 0}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-amber-50 hover:border-amber-400 transition-all disabled:opacity-50"
              >
                <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-amber-500/30">
                  <ShoppingBasket size={22} />
                </div>
                <div className="text-left flex-1">
                  <p className="font-bold text-slate-900">Split Bill per Item</p>
                  <p className="text-slate-500 text-sm">Pilih item spesifik yang ingin dibayar</p>
                </div>
                <div className="text-right">
                  <p className="font-black text-amber-600 text-lg">{unpaidItemsList.reduce((a: number, i: any) => a + i.unpaidQty, 0)}</p>
                  <p className="text-xs text-slate-400">item tersedia</p>
                </div>
              </button>

              {totalUnpaid <= 0 && (
                <div className="text-center py-4 text-slate-400 text-sm">Semua pesanan telah lunas.</div>
              )}
            </div>
          )}

          {/* ── SELECT SEATS ──────────────────────────────────────────── */}
          {step === "select_seats" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Pilih Seat yang Dibayar</p>
                <button onClick={selectAllUnpaidSeats} className="text-xs text-purple-600 hover:text-purple-700 font-bold">Pilih Semua</button>
              </div>

              {paidSeats.map((sp) => (
                <div key={sp.seatNo} className="flex items-center gap-3 p-3 rounded-xl bg-emerald-50 opacity-70 border border-emerald-100">
                  <CheckCircle2 size={18} className="text-emerald-500 shrink-0" />
                  <div className="flex-1 text-sm">
                    <span className="font-semibold text-emerald-800">Seat {sp.seatNo}</span>
                    <span className="text-emerald-600 ml-2">{fmt(sp.subtotal)}</span>
                  </div>
                  <span className="text-xs bg-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full font-medium">Lunas</span>
                </div>
              ))}

              {unpaidSeats.map((sp) => {
                const isSel = selectedSeats.includes(sp.seatNo)
                return (
                  <button key={sp.seatNo} onClick={() => toggleSeat(sp.seatNo)}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left ${isSel ? "border-purple-400 bg-purple-50" : "border-slate-100 bg-slate-50 hover:border-slate-300"}`}
                  >
                    {isSel ? <CheckCircle2 size={18} className="text-purple-500 shrink-0" /> : <Circle size={18} className="text-slate-300 shrink-0" />}
                    <div className="flex-1">
                      <p className={`font-semibold text-sm ${isSel ? "text-purple-900" : "text-slate-700"}`}>Seat {sp.seatNo}</p>
                      {sp.paidAmount > 0 && <p className="text-xs text-emerald-600">Dibayar: {fmt(sp.paidAmount)}</p>}
                    </div>
                    <span className={`font-bold text-sm ${isSel ? "text-purple-700" : "text-slate-600"}`}>
                      {fmt(sp.subtotal - (sp.paidAmount || 0))}
                    </span>
                  </button>
                )
              })}

              {selectedSeats.length > 0 && (
                <>
                  <div className="bg-purple-50 rounded-xl p-3 flex justify-between items-center border border-purple-100">
                    <span className="text-purple-700 font-semibold text-sm">{selectedSeats.length} seat dipilih</span>
                    <span className="text-purple-900 font-black">{fmt(seatSelectedTotal)}</span>
                  </div>
                  <button
                    onClick={() => setStep("select_method")}
                    className="w-full py-3.5 bg-gradient-to-r from-purple-500 to-violet-500 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-lg"
                  >
                    Lanjut Pilih Metode <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* ── SELECT ITEMS ──────────────────────────────────────────── */}
          {step === "select_items" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Pilih Item yang Dibayar</p>
                <button onClick={selectAllItems} className="text-xs text-amber-600 hover:text-amber-700 font-bold">Pilih Semua</button>
              </div>

              {unpaidItemsList.map((item: any, idx: number) => {
                const stateItem = selectedItemsState.find(s => s.menuId === item.menuId && s.seat === item.seat)
                const qtySelected = stateItem?.selectedQty ?? 0
                const isSelected = qtySelected > 0
                return (
                  <div key={`${item.menuId}-${item.seat}-${idx}`}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border-2 transition-all ${isSelected ? "border-amber-400 bg-amber-50" : "border-slate-100 bg-slate-50"}`}
                  >
                    <div className="flex-1">
                      <p className={`font-semibold text-sm ${isSelected ? "text-amber-900" : "text-slate-700"}`}>{item.menuName}</p>
                      <p className="text-xs text-slate-500">Seat {item.seat} · Sisa {item.unpaidQty} pcs · {fmt(item.price)}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => updateSelectedQty(item.menuId, item.seat, -1)}
                        disabled={qtySelected === 0}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border bg-white border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      ><Minus size={14} /></button>
                      <span className="w-5 text-center font-bold text-slate-800 text-sm">{qtySelected}</span>
                      <button
                        onClick={() => updateSelectedQty(item.menuId, item.seat, 1)}
                        disabled={qtySelected >= item.unpaidQty}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border bg-white border-slate-200 text-slate-500 hover:border-amber-300 hover:text-amber-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      ><Plus size={14} /></button>
                    </div>
                  </div>
                )
              })}

              {numSelectedItems > 0 && (
                <>
                  <div className="bg-amber-50 rounded-xl p-3 flex justify-between items-center border border-amber-200 mt-4">
                    <span className="text-amber-700 font-semibold text-sm">{numSelectedItems} item dipilih</span>
                    <span className="text-amber-900 font-black">{fmt(itemSelectedTotal)}</span>
                  </div>
                  <button
                    onClick={() => setStep("select_method")}
                    className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold rounded-2xl flex items-center justify-center gap-2 shadow-lg"
                  >
                    Lanjut Pilih Metode <ChevronRight size={18} />
                  </button>
                </>
              )}
            </div>
          )}

          {/* ── SELECT METHOD ─────────────────────────────────────────── */}
          {step === "select_method" && (
            <div className="space-y-3">
              <div className="bg-slate-50 rounded-xl p-3 border border-slate-100 flex justify-between text-sm mb-2">
                <span className="text-slate-500 font-medium">Total yang Dibayar</span>
                <span className="font-black text-slate-800">{fmt(currentBillAmount)}</span>
              </div>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-wider">Pilih Metode Pembayaran</p>

              <button
                onClick={() => { setStep("cash_input"); setCashTendered(""); setError(null) }}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-emerald-50 hover:border-emerald-400 transition-all"
              >
                <div className="w-12 h-12 rounded-xl bg-emerald-500 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-emerald-500/30">
                  <Banknote size={22} />
                </div>
                <div className="text-left flex-1">
                  <p className="font-bold text-slate-900">Tunai (Cash)</p>
                  <p className="text-slate-500 text-sm">Hitung kembalian secara otomatis</p>
                </div>
                <ChevronRight size={20} className="text-emerald-400" />
              </button>

              {/* Midtrans Online Payment */}
              <button
                onClick={processMidtrans}
                disabled={!snapReady || isLoading || !navigator.onLine}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl border-2 border-transparent bg-violet-50 hover:border-violet-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-violet-500/30">
                  {isLoading ? <Loader2 size={20} className="animate-spin" /> : <QrCode size={22} />}
                </div>
                <div className="text-left flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-slate-900">QRIS / Transfer / Kartu</p>
                    {(!snapReady || !navigator.onLine) && (
                      <span className="text-[10px] font-semibold bg-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                        Hanya Online
                      </span>
                    )}
                  </div>
                  <p className="text-slate-500 text-sm">
                    {!navigator.onLine
                      ? "Tidak tersedia saat offline (gunakan Tunai)"
                      : !snapReady
                      ? "Menghubungkan Midtrans..."
                      : isLoading
                      ? "Membuka Midtrans..."
                      : "Dibayar via Midtrans"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Smartphone size={14} className="text-violet-400" />
                  <ChevronRight size={20} className="text-violet-400" />
                </div>
              </button>

              {/* Non-cash manual: transfer / kartu debit-kredit di EDC */}
              <details className="rounded-2xl border border-slate-200 bg-slate-50 open:bg-white">
                <summary className="cursor-pointer list-none px-4 py-3 text-sm font-bold text-slate-700 flex items-center gap-2">
                  <CreditCard size={16} className="text-slate-400" />
                  Catat Transfer / Kartu Manual
                  <ChevronRight size={16} className="ml-auto text-slate-400" />
                </summary>
                <div className="px-4 pb-4 space-y-2">
                  <select
                    value={manualMethod}
                    onChange={(e) => setManualMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700"
                  >
                    <option value="transfer">Transfer Bank</option>
                    <option value="debit">Kartu Debit (EDC)</option>
                    <option value="credit">Kartu Kredit (EDC)</option>
                    <option value="ewallet">E-Wallet</option>
                  </select>
                  <input
                    value={manualRef}
                    onChange={(e) => setManualRef(e.target.value)}
                    placeholder="No. referensi / approval code"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"
                  />
                  <button
                    onClick={recordManualNonCash}
                    disabled={isLoading || !manualRef.trim()}
                    className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-800 transition-colors"
                  >
                    {isLoading ? "Menyimpan..." : `Tandai Lunas ${fmt(currentBillAmount)}`}
                  </button>
                  <p className="text-[11px] text-slate-500">
                    Nomor referensi wajib diisi dan dipakai untuk mencegah pencatatan ganda.
                  </p>
                </div>
              </details>

              {process.env.NODE_ENV === "development" && (
                <button onClick={forceCompleteMidtrans} disabled={isLoading}
                  className="w-full mt-2 py-2 text-xs font-bold text-slate-500 bg-slate-100 rounded-xl hover:bg-slate-200 transition-all border border-slate-200 border-dashed"
                >
                  🚀 (Dev Only) Simulasi Sukses Tanpa Midtrans
                </button>
              )}
            </div>
          )}

          {/* ── CASH INPUT ────────────────────────────────────────────── */}
          {step === "cash_input" && (
            <div className="space-y-4">
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex justify-between items-center">
                <span className="text-slate-500 font-medium text-sm">Total Tagihan</span>
                <span className="font-black text-xl text-slate-800">{fmt(currentBillAmount)}</span>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2 flex items-center gap-2">
                  <Wallet size={16} className="text-emerald-500" />
                  Uang yang Diterima dari Pelanggan
                </label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">Rp</span>
                  <input
                    type="number" autoFocus placeholder={String(currentBillAmount)}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value ? Number(e.target.value) : "")}
                    className="w-full pl-10 pr-4 py-4 text-xl font-bold rounded-2xl border-2 border-slate-200 focus:border-emerald-400 focus:ring-4 focus:ring-emerald-400/20 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  currentBillAmount,
                  Math.ceil(currentBillAmount / 10000) * 10000,
                  Math.ceil(currentBillAmount / 50000) * 50000,
                  Math.ceil(currentBillAmount / 100000) * 100000,
                  200000, 500000,
                ].filter((v, i, arr) => v > 0 && arr.indexOf(v) === i).slice(0, 6).map((amount) => (
                  <button key={amount} onClick={() => setCashTendered(amount)}
                    className={`py-2 px-3 text-xs font-bold rounded-xl border-2 transition-all ${cashTendered === amount ? "border-emerald-400 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white text-slate-600 hover:border-emerald-300"}`}
                  >{fmt(amount)}</button>
                ))}
              </div>

              {cashTendered !== "" && (
                <div className={`rounded-2xl p-4 border-2 ${Number(cashTendered) >= currentBillAmount ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50"}`}>
                  <div className="flex justify-between items-center">
                    <span className={`font-bold text-sm ${Number(cashTendered) >= currentBillAmount ? "text-emerald-700" : "text-amber-700"}`}>
                      {Number(cashTendered) >= currentBillAmount ? "💰 Kembalian" : "⚠️ Sisa Tagihan (Dibayar Sebagian)"}
                    </span>
                    <span className={`text-2xl font-black ${Number(cashTendered) >= currentBillAmount ? "text-emerald-600" : "text-amber-600"}`}>
                      {Number(cashTendered) >= currentBillAmount ? fmt(cashChange) : fmt(currentBillAmount - Number(cashTendered))}
                    </span>
                  </div>
                </div>
              )}

              <button
                onClick={handleCashPayment}
                disabled={isLoading || cashTendered === "" || Number(cashTendered) <= 0}
                className={`w-full py-4 text-white font-black rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 text-base ${
                  Number(cashTendered) >= currentBillAmount
                    ? "bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-emerald-500/25"
                    : "bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 shadow-amber-500/25"
                } disabled:opacity-50`}
              >
                {isLoading ? <Loader2 size={18} className="animate-spin" /> : <Banknote size={18} />}
                {isLoading ? "Memproses..." :
                  Number(cashTendered) >= currentBillAmount
                    ? `Lunas · ${fmt(currentBillAmount)}`
                    : `Bayar Sebagian · ${fmt(Number(cashTendered))}`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
