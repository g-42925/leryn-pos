"use client"

import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { PackageOpen, Plus, Loader2, RefreshCw, ArrowDownCircle, Calendar, List, Layers, CookingPot, Check } from "lucide-react"
import useGlobalState from "@/store/global"
import { getInventoryItemsAction, updateStockAction, getInventoryBatchesAction, setReorderPointAction, setAdditionalMenuAvailabilityAction, getStockTransfersForBranchAction, receiveStockTransferAction } from "@/app/actions/manage-inventory"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getPreparedIngredientsAction } from "@/app/actions/prepared-ingredients"
import { convertRawToPreparedStockAction } from "@/app/actions/prepared-stock"
import { computePreparedYieldQty } from "@/lib/prepared-ingredient"
import { validateStockTransferReceipt } from "@/lib/stock-transfer"

interface PreparedOption {
  _id: string
  name: string
  unit: string
  usageUnit: string
  conversionValue?: number
  price: number
  yieldPercent?: number
  sourcePurchaseItemId?: string | null
}

interface StockTransferRow {
  _id: string
  itemName: string
  stockUnit: string
  sentQuantity: number
  receivedQuantity: number | null
  status: "sent" | "received"
  sentAt: string
  expirationDate: string | null
  isContinuousWeight: boolean
  receiptNotes: string
}

const UNIT_LABELS: Record<string, string> = {
  KG: "Kilogram (kg)",
  G: "Gram (g)",
  L: "Liter (L)",
  ML: "Milliliter (ml)",
  PCS: "Pieces (pcs)",
}

function unitLabel(unit?: string) {
  if (!unit) return ""
  return UNIT_LABELS[unit.toUpperCase()] || unit
}

function StockManager({ item, accountId, onUpdate, disabled, preparedOptions = [] }: { item: any; accountId: string; onUpdate: () => void; disabled?: boolean; preparedOptions?: PreparedOption[] }) {
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<'out' | 'convert' | null>(null)
  const [amount, setAmount] = useState("")
  const [source, setSource] = useState("")
  const [preparedId, setPreparedId] = useState("")
  const [rawUnit, setRawUnit] = useState("")
  const selectedPrepared = preparedOptions.find((p) => p._id === preparedId) || null
  const activeRawUnit = rawUnit || item.usageUnit
  const stockUnit = item.stockUnit || item.unit
  const rawUnitOptions = stockUnit && stockUnit !== item.usageUnit ? [item.usageUnit, stockUnit] : [item.usageUnit]
  const preparedYieldPercent = selectedPrepared && Number(selectedPrepared.yieldPercent) > 0
    ? Number(selectedPrepared.yieldPercent)
    : 100
  const previewResult = (() => {
    const rawAmount = Number(amount)
    if (!selectedPrepared || !Number.isFinite(rawAmount) || rawAmount <= 0) return null
    const rawConversion = Number(item.conversionValue) || 1
    const rawInStockUnit = activeRawUnit === stockUnit && stockUnit !== item.usageUnit
    const rawAmountInUsageUnit = rawInStockUnit ? rawAmount * rawConversion : rawAmount
    return computePreparedYieldQty(rawAmountInUsageUnit, preparedYieldPercent)
  })()

  const handleConvert = async () => {
    const rawAmount = Number(amount)
    if (!preparedId || !Number.isFinite(rawAmount) || rawAmount <= 0) return
    setLoading(true)
    const result = await convertRawToPreparedStockAction(
      accountId,
      item._id,
      preparedId,
      rawAmount,
      activeRawUnit
    )
    if (result.success) {
      setMode(null)
      setAmount("")
      setRawUnit("")
      setPreparedId("")
      onUpdate()
    } else {
      alert(result.message)
    }
    setLoading(false)
  }

  const handleApply = async () => {
    const val = Number(amount)
    const activeMode = mode === 'convert' ? null : mode
    if (!activeMode || isNaN(val) || val <= 0) return
    setLoading(true)
    const result = await updateStockAction(item._id, accountId, activeMode, val, undefined, source.trim() || undefined)
    if (result.success) {
      setMode(null)
      setAmount("")
      setSource("")
      onUpdate()
    } else {
      alert(result.message)
    }
    setLoading(false)
  }

  if (mode === 'convert') {
    return (
      <div className="flex flex-col gap-2 min-w-[240px] max-w-[320px]">
        <select
          value={preparedId}
          onChange={(e) => { setPreparedId(e.target.value) }}
          disabled={loading}
          aria-label={`Prepared ingredient tujuan ${item.name}`}
          className="w-full px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="">Pilih prepared ingredient…</option>
          {preparedOptions.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            step="any"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            className="flex-1 min-w-0 px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
            placeholder={`Jumlah pakai (${activeRawUnit})`}
            aria-label={`Jumlah pakai bahan mentah ${item.name}`}
            autoFocus
            disabled={loading}
          />
          {rawUnitOptions.length > 1 && (
            <select
              value={activeRawUnit}
              onChange={(e) => setRawUnit(e.target.value)}
              disabled={loading}
              aria-label={`Jenis konversi ${item.name}`}
              className="px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              {rawUnitOptions.map((u) => (
                <option key={u} value={u}>{unitLabel(u)}</option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleConvert} disabled={loading || !preparedId} className="px-3 py-1.5 bg-teal-600 text-white rounded-md text-sm font-medium hover:bg-teal-700 disabled:opacity-50 transition-colors shadow-sm">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Ubah"}
          </button>
          <button onClick={() => { setMode(null); setAmount(""); setRawUnit(""); setPreparedId("") }} disabled={loading} className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium rounded-md text-sm hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors shadow-sm">
            Batal
          </button>
        </div>
      </div>
    )
  }

  if (mode) {
    return (
      <div className="flex flex-col gap-2 min-w-[220px]">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="number"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            className="w-24 px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
            placeholder={`Jml (${item.usageUnit})`}
            autoFocus
            disabled={loading}
          />
        </div>
        {mode === 'out' && (
          <input
            type="text"
            value={source}
            onChange={e => setSource(e.target.value)}
            className="w-full px-2 py-1.5 text-sm border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-400"
            placeholder="Penyebab (opsional)"
            disabled={loading}
          />
        )}
        <div className="flex items-center gap-2">
          <button onClick={handleApply} disabled={loading} className="px-3 py-1.5 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 transition-colors shadow-sm">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "OK"}
          </button>
          <button onClick={() => { setMode(null); setAmount(""); setSource(""); }} disabled={loading} className="px-3 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium rounded-md text-sm hover:bg-slate-300 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors shadow-sm">
            Batal
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex items-center gap-1">
        <button
          onClick={() => setMode('out')}
          disabled={disabled}
          className="p-1.5 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-md transition-colors border border-rose-200 dark:border-rose-500/30 shadow-sm disabled:opacity-30"
          title={disabled ? "" : "Buang Stock (rusak/waste)"}
        >
          <ArrowDownCircle size={18} />
        </button>
        {preparedOptions.length > 0 && (
          <button
            onClick={() => { setMode('convert'); setAmount(""); setRawUnit(""); setPreparedId(preparedOptions[0]._id) }}
            disabled={disabled}
            className="p-1.5 bg-teal-50 dark:bg-teal-500/10 hover:bg-teal-100 dark:hover:bg-teal-500/20 text-teal-600 dark:text-teal-400 rounded-md transition-colors border border-teal-200 dark:border-teal-500/30 shadow-sm disabled:opacity-30"
            title={disabled ? "" : "Ubah menjadi Prepared Stock"}
            aria-label={`Ubah ${item.name} menjadi Prepared Stock`}
          >
            <CookingPot size={18} />
          </button>
        )}
      </div>
    </div>
  )
}

export default function ManageInventoryPage() {
  const { accountId, role, branch: userBranch, hasHydrated, permission } = useGlobalState()
  const isSuperadmin = role === 'superadmin'
  const canManageInventory = isSuperadmin || (permission && permission.includes("mengelola inventory"))

  const [items, setItems] = useState<any[]>([])
  const [branches, setBranches] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [filterBranchId, setFilterBranchId] = useState("")
  const [error, setError] = useState("")
  const [activeView, setActiveView] = useState<"stock" | "receipts">("stock")

  const [preparedOptions, setPreparedOptions] = useState<PreparedOption[]>([])
  const [transfers, setTransfers] = useState<StockTransferRow[]>([])
  const [receiptQuantities, setReceiptQuantities] = useState<Record<string, string>>({})
  const [receiptNotes, setReceiptNotes] = useState<Record<string, string>>({})
  const [receivingTransferId, setReceivingTransferId] = useState("")

  const [expandedItemId, setExpandedItemId] = useState<string | null>(null)
  const [itemBatches, setItemBatches] = useState<any[]>([])
  const [loadingBatches, setLoadingBatches] = useState(false)

  const loadData = async () => {
    if (!accountId) return
    setLoading(true)
    setError("")
    try {
      const data = await getInventoryItemsAction(accountId)
      if (data.success) {
        setItems(data.items || [])
      } else {
        setError(data.message || "Gagal memuat data")
      }
    } catch (e: any) {
      console.error(e)
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const transferBranchId = isSuperadmin ? filterBranchId : String(userBranch || "")
  const loadTransfers = useCallback(async () => {
    if (!accountId || !canManageInventory || !transferBranchId) {
      setTransfers([])
      return
    }

    try {
      const result = await getStockTransfersForBranchAction(accountId, transferBranchId)
      if (result.success) {
        setTransfers(result.data || [])
      } else {
        setError(result.message || "Gagal memuat transfer stok.")
      }
    } catch (e: any) {
      console.error(e)
      setError(e.message || "Gagal memuat transfer stok.")
    }
  }, [accountId, canManageInventory, transferBranchId])
  const pendingTransfers = transfers.filter((transfer) => transfer.status === "sent")
  const pendingTransferCount = pendingTransfers.length

  useEffect(() => {
    if (hasHydrated) void loadTransfers()
  }, [hasHydrated, loadTransfers])

  const handleReceiveTransfer = async (transfer: StockTransferRow) => {
    if (!accountId || !transferBranchId) return
    const quantity = Number(receiptQuantities[transfer._id] ?? transfer.sentQuantity)
    const notes = receiptNotes[transfer._id] || ""
    const validationError = validateStockTransferReceipt(
      transfer.sentQuantity,
      quantity,
      transfer.isContinuousWeight,
      notes
    )
    if (validationError) {
      setError(validationError)
      return
    }

    setError("")
    setReceivingTransferId(transfer._id)
    try {
      const result = await receiveStockTransferAction(accountId, transferBranchId, transfer._id, quantity, notes)
      if (!result.success) {
        setError(result.message || "Gagal mengonfirmasi penerimaan.")
        return
      }
      await Promise.all([loadData(), loadTransfers()])
    } catch (e: any) {
      console.error(e)
      setError(e.message || "Gagal mengonfirmasi penerimaan.")
    } finally {
      setReceivingTransferId("")
    }
  }

  const handleViewBatches = async (itemId: string) => {
    if (expandedItemId === itemId) {
      setExpandedItemId(null)
      return
    }

    setExpandedItemId(itemId)
    setLoadingBatches(true)
    try {
      const result = await getInventoryBatchesAction(itemId, accountId!)
      if (result.success) {
        setItemBatches(result.data)
      } else {
        alert(result.message)
      }
    } catch (e: any) {
      console.error(e)
    } finally {
      setLoadingBatches(false)
    }
  }

  useEffect(() => {
    if (hasHydrated && accountId) {
      loadData()
      getBranchesAction(accountId).then(res => {
        if (res.success) setBranches(res.data || [])
      })
      getPreparedIngredientsAction(accountId).then(res => {
        if (res.success) setPreparedOptions((res.data || []) as PreparedOption[])
      })
    } else if (hasHydrated) {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountId, hasHydrated, isSuperadmin, userBranch])

  const visibleItems = isSuperadmin
    ? items.filter((i) => !filterBranchId || String(i.branchId?._id || i.branchId) === filterBranchId)
    : items.filter((i) => (i.branchId?._id || String(i.branchId)) === userBranch)

  if (!hasHydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950" role="status" aria-label="Memuat data inventory">
        <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
      </div>
    )
  }

  if (!accountId) {
    return (
      <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans w-full">
        <div className="max-w-6xl mx-auto space-y-8">
          <header>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Item Inventory</h1>
            <p className="text-slate-700 dark:text-slate-300 mt-2">Kelola daftar barang, satuan, dan penyesuaian stock (in/out) di sini.</p>
          </header>
          <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-center text-red-600 dark:text-red-400 font-semibold">
            Error: Account ID tidak ditemukan. Harap login ulang.
          </div>
        </div>
      </main>
    )
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950" role="status" aria-label="Memuat data inventory">
        <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans w-full">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Item Inventory</h1>
            <p className="text-slate-700 dark:text-slate-300 mt-2">Kelola daftar barang, satuan, dan penyesuaian stock (in/out) di sini.</p>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link
              href={`/admin-dashboard/inventory-transactions`}
              className="h-10 px-4 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm"
            >
              <List size={18} className="mr-2" /> Riwayat Transaksi
            </Link>
            <div className="h-14 w-14 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform -rotate-3">
              <PackageOpen size={28} />
            </div>
          </div>
        </header>

        <section className="space-y-4">
          {error && <div className="text-red-500 text-sm font-medium">{error}</div>}

          <div className="grid grid-cols-2 gap-3" role="group" aria-label="Tampilan raw stock">
            <button
              type="button"
              aria-pressed={activeView === "stock"}
              onClick={() => setActiveView("stock")}
              className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl border font-semibold text-sm transition-colors ${
                activeView === "stock"
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-300"
              }`}
            >
              <PackageOpen size={18} /> Stok
            </button>
            <button
              type="button"
              aria-pressed={activeView === "receipts"}
              onClick={() => setActiveView("receipts")}
              className={`flex items-center justify-center gap-2 px-5 py-3 rounded-xl border font-semibold text-sm transition-colors ${
                activeView === "receipts"
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-indigo-300"
              }`}
            >
              <Check size={18} /> Penerimaan
              {pendingTransferCount > 0 && (
                <span className={`rounded-full px-2 py-0.5 text-xs ${
                  activeView === "receipts"
                    ? "bg-white/20 text-white"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                }`}>
                  {pendingTransferCount}
                </span>
              )}
            </button>
          </div>

          {activeView === "stock" && (
          <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-bold">Daftar Item & Stock ({visibleItems.length})</h2>
            <div className="flex items-center gap-3">
              {isSuperadmin && (
                <select
                  value={filterBranchId}
                  onChange={(e) => setFilterBranchId(e.target.value)}
                  aria-label="Filter cabang"
                  className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="">Semua Cabang</option>
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>{b.name}</option>
                  ))}
                </select>
              )}
              <button onClick={loadData} className="text-indigo-600 hover:text-indigo-700 flex items-center gap-1 text-sm font-medium transition-colors">
                <RefreshCw size={16} /> <span>Refresh</span>
              </button>
            </div>
          </div>

          </>
          )}

          {activeView === "receipts" && (
          <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Penerimaan dari Pusat</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Konfirmasi jumlah aktual agar stok cabang diperbarui.</p>
            </div>
            <div className="flex items-center gap-3">
              {isSuperadmin && (
                <select
                  value={filterBranchId}
                  onChange={(e) => setFilterBranchId(e.target.value)}
                  aria-label="Filter cabang penerimaan"
                  className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  <option value="">Pilih cabang</option>
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>{b.name}</option>
                  ))}
                </select>
              )}
              <button
                onClick={() => void loadTransfers()}
                className="text-indigo-600 hover:text-indigo-700 flex items-center gap-1 text-sm font-medium transition-colors"
              >
                <RefreshCw size={16} /> <span>Refresh</span>
              </button>
            </div>
          </div>

          {canManageInventory ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-bold">Daftar Pengiriman</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Stok cabang bertambah sesuai jumlah aktual setelah penerimaan dikonfirmasi.</p>
              </div>
              {!transferBranchId ? (
                <p className="p-5 text-sm text-slate-500 dark:text-slate-400">Pilih cabang untuk melihat transfer stok.</p>
              ) : transfers.length === 0 ? (
                <p className="p-5 text-sm text-slate-500 dark:text-slate-400">Belum ada riwayat pengiriman stok ke cabang ini.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {transfers.map((transfer) => {
                    const quantity = receiptQuantities[transfer._id] ?? String(transfer.sentQuantity)
                    const notes = receiptNotes[transfer._id] || ""
                    const isReceiving = receivingTransferId === transfer._id
                    return (
                      <div key={transfer._id} className="p-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{transfer.itemName}</span>
                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${transfer.status === "received" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"}`}>
                              {transfer.status === "received" ? "Diterima" : "Menunggu penerimaan"}
                            </span>
                          </div>
                          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                            Dikirim {transfer.sentQuantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {transfer.stockUnit}
                            {transfer.status === "received" && typeof transfer.receivedQuantity === "number"
                              ? ` · Diterima ${transfer.receivedQuantity.toLocaleString("id-ID", { maximumFractionDigits: 3 })} ${transfer.stockUnit}`
                              : ""}
                            {" · "}{new Date(transfer.sentAt).toLocaleString("id-ID")}
                          </p>
                          {transfer.status === "received" && transfer.receiptNotes && (
                            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Catatan: {transfer.receiptNotes}</p>
                          )}
                        </div>
                        {transfer.status === "sent" && (
                          <div className="flex flex-col sm:flex-row gap-2 lg:min-w-[520px]">
                            <input
                              type="number"
                              min="0"
                              max={transfer.sentQuantity}
                              step={transfer.isContinuousWeight ? "0.001" : "1"}
                              value={quantity}
                              onChange={(e) => setReceiptQuantities((current) => ({ ...current, [transfer._id]: e.target.value }))}
                              aria-label={`Jumlah diterima untuk ${transfer.itemName}`}
                              className="w-full sm:w-36 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                            />
                            <input
                              value={notes}
                              onChange={(e) => setReceiptNotes((current) => ({ ...current, [transfer._id]: e.target.value }))}
                              aria-label={`Catatan penerimaan ${transfer.itemName}`}
                              placeholder="Catatan jika jumlah berbeda"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                            />
                            <button
                              onClick={() => handleReceiveTransfer(transfer)}
                              disabled={isReceiving || !canManageInventory}
                              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-semibold disabled:opacity-50 flex items-center justify-center gap-2"
                            >
                              {isReceiving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Check size={16} /> Konfirmasi</>}
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-slate-500 dark:text-slate-400">
              Anda tidak memiliki izin untuk mengelola penerimaan inventory.
            </div>
          )}

          </>
          )}

          {activeView === "stock" && (
          <>
          <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
            {!canManageInventory && (
              <div className="absolute inset-0 z-10 bg-white/60 dark:bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center">
                <div className="bg-slate-800 text-white px-6 py-3 rounded-xl shadow-xl font-medium flex items-center gap-2">
                  <span className="text-xl">🔒</span> Anda tidak memiliki izin untuk mengelola inventory.
                </div>
              </div>
            )}
            {visibleItems.length === 0 ? (
              <div className="py-16 text-center text-slate-500 dark:text-slate-400">
                Belum ada item inventory.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                      <th className="pr-6 py-4 pl-6 font-semibold text-slate-500 dark:text-slate-400">Nama Barang</th>
                      {isSuperadmin && <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-1/6">Cabang</th>}
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-1/6">Satuan</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-1/6">Satuan penggunaan</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[140px]">HPP / Satuan</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[140px]">Batas min.</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[200px]">Sisa Stock</th>
                      <th className="px-6 py-4 font-semibold text-slate-500 dark:text-slate-400 w-[200px]">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleItems.map((item) => (
                      <React.Fragment key={item._id}>
                        <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="pr-6 py-4 pl-6 font-medium">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2">
                                <span>{item.name}</span>
                              </div>
                            </div>
                          </td>
                          {isSuperadmin && (
                            <td className="px-6 py-4">
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {item.branchId?.name || branches.find(b => b._id === String(item.branchId))?.name || 'N/A'}
                              </span>
                            </td>
                          )}
                          <td className="px-6 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              <span className="text-xs uppercase mr-1 text-slate-400 font-bold">{item.stockUnit}</span>
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-sm font-medium bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              <span className="text-xs uppercase mr-1 text-slate-400 font-bold">{item.usageUnit}</span>
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-slate-400 font-medium">Rp</span>
                              <span className="text-sm tabular-nums font-medium">
                                {(Number(item.costPerUsageUnit) || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <input
                              type="number"
                              min={0}
                              step="any"
                              inputMode="decimal"
                              defaultValue={item.reorderPoint ?? 0}
                              disabled={!canManageInventory}
                              aria-label={`Batas minimum stok untuk ${item.name}`}
                              onBlur={async (e) => {
                                const next = Number(e.target.value)
                                const prev = Number(item.reorderPoint ?? 0)
                                if (!Number.isFinite(next) || next < 0) {
                                  e.target.value = String(prev)
                                  return
                                }
                                if (next === prev) return
                                const res = await setReorderPointAction(item._id, accountId!, next)
                                if (!res.success) {
                                  setError(res.message || "Gagal menyimpan batas minimum.")
                                  e.target.value = String(prev)
                                }
                              }}
                              className="w-24 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-sm tabular-nums focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                            />
                          </td>
                          <td className="px-6 py-4">
                            {item.isContinuousWeight ? (
                              <span className="font-bold text-lg">{item.stockQty ? Number(item.stockQty).toFixed(2) : 0} <span className="text-sm font-medium text-slate-500">{item.stockUnit}</span></span>
                            ) : (
                              <span className="font-bold text-lg">{item.stockQty ? Number(item.stockQty) : 0} <span className="text-sm font-medium text-slate-500">{item.stockUnit}</span></span>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <StockManager
                                item={item}
                                accountId={accountId!}
                                preparedOptions={preparedOptions}
                                onUpdate={() => {
                                  loadData();
                                  if (expandedItemId === item._id) {
                                    handleViewBatches(item._id);
                                  }
                                }}
                                disabled={!canManageInventory}
                              />
                              <button
                                type="button"
                                disabled={!canManageInventory}
                                aria-pressed={Boolean(item.availableAsAdditional)}
                                aria-label={`${item.availableAsAdditional ? "Nonaktifkan" : "Aktifkan"} ${item.name} sebagai additional menu`}
                                title={item.availableAsAdditional ? "Additional menu: aktif" : "Jadikan additional menu"}
                                onClick={async () => {
                                  const next = !item.availableAsAdditional
                                  const res = await setAdditionalMenuAvailabilityAction(item._id, accountId!, next)
                                  if (res.success) loadData()
                                  else setError(res.message || "Gagal mengubah status additional menu.")
                                }}
                                className={`p-1.5 rounded-md transition-colors border shadow-sm disabled:opacity-30 ${
                                  item.availableAsAdditional
                                    ? "bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30"
                                    : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                                }`}
                              >
                                {item.availableAsAdditional ? <Check size={18} /> : <Plus size={18} />}
                              </button>
                              {item.hasExpiry !== false && (
                                <button
                                  onClick={() => handleViewBatches(item._id)}
                                  aria-expanded={expandedItemId === item._id}
                                  aria-label={`Lihat riwayat batch untuk ${item.name}`}
                                  className="p-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-md transition-colors border border-slate-200 dark:border-slate-700 shadow-sm"
                                >
                                  <Layers size={18} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                        {expandedItemId === item._id && item.hasExpiry !== false && (
                          <tr className="bg-slate-50/50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
                            <td colSpan={isSuperadmin ? 8 : 7} className="px-6 py-4">
                              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm">
                                <h4 className="text-sm font-bold mb-3 flex items-center gap-2">
                                  <PackageOpen size={16} /> Riwayat Batch
                                </h4>
                                {loadingBatches ? (
                                  <div className="flex items-center justify-center p-4">
                                    <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                                  </div>
                                ) : itemBatches.length === 0 ? (
                                  <div className="text-sm text-slate-500 dark:text-slate-400 p-2 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                                    Belum ada batch untuk item ini.
                                  </div>
                                ) : (
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-sm text-left">
                                      <thead>
                                        <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-700">
                                          <th className="pb-2 font-medium">No. Batch</th>
                                          <th className="pb-2 font-medium">Masuk (Sisa)</th>
                                          <th className="pb-2 font-medium">Sumber</th>
                                          <th className="pb-2 font-medium">Diterima cabang</th>
                                          <th className="pb-2 font-medium">Tanggal Kedaluwarsa</th>
                                          <th className="pb-2 font-medium">Status</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                                        {itemBatches.map(batch => (
                                          <tr key={batch._id}>
                                            <td className="py-2 font-medium">{batch.batchNumber}</td>
                                            <td className="py-2">
                                              {batch.currentUsageQty} <span className="text-xs text-slate-500">{item.usageUnit}</span>
                                            </td>
                                            <td className="py-2">
                                              <div>{batch.sourcePoNumber || "Penerimaan cabang"}</div>
                                              {batch.sourceBatchNumber && <div className="text-xs text-slate-500">{batch.sourceBatchNumber}</div>}
                                            </td>
                                            <td className="py-2">{batch.createdAt ? new Date(batch.createdAt).toLocaleDateString("id-ID") : "—"}</td>
                                            <td className="py-2">
                                              {batch.expirationDate ? (
                                                <span className="flex items-center gap-1 text-amber-600 dark:text-amber-500">
                                                  <Calendar size={14} />
                                                  {new Date(batch.expirationDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                                </span>
                                              ) : (
                                                <span className="text-slate-400">-</span>
                                              )}
                                            </td>
                                            <td className="py-2">{batch.status === "depleted" ? "Habis" : "Aktif"}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          </>
          )}

        </section>
      </div>
    </main>
  )
}
