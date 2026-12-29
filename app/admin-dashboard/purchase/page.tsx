"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Truck, Loader2, Plus, ClipboardList, ArrowLeft, X, Pencil, PackageCheck } from "lucide-react"
import useGlobalState from "@/store/global"
import {
  createPurchaseItemAction,
  createStockUnitAction,
  getPurchaseItemsAction,
  getStockUnitsAction,
  listPurchasesAction,
  receivePurchasePartialAction,
  recordPurchaseOrderAction,
  updatePurchaseItemAction,
  updatePurchaseRecordAction,
} from "@/app/actions/purchase"

interface UnitOption {
  key: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  isContinuousWeight: boolean
}

interface StockUnitRow {
  _id: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  isContinuousWeight: boolean
}

const BUILTIN_UNITS: UnitOption[] = [
  { key: "KG", stockUnit: "KG", usageUnit: "G", conversionValue: 1000, isContinuousWeight: true },
  { key: "L", stockUnit: "L", usageUnit: "ML", conversionValue: 1000, isContinuousWeight: true },
  { key: "M", stockUnit: "M", usageUnit: "CM", conversionValue: 100, isContinuousWeight: true },
  { key: "PCS", stockUnit: "PCS", usageUnit: "PCS", conversionValue: 1, isContinuousWeight: false },
  { key: "PACK", stockUnit: "PACK", usageUnit: "PACK", conversionValue: 1, isContinuousWeight: false },
  { key: "BOX", stockUnit: "BOX", usageUnit: "BOX", conversionValue: 1, isContinuousWeight: false },
];

function unitLabel(u: UnitOption) {
  return u.isContinuousWeight ? `${u.stockUnit} → ${u.usageUnit} (×${u.conversionValue})` : u.stockUnit
}

function StockUnitBuilder({ accountId, onCreated, onCancel }: { accountId: string; onCreated: (u: StockUnitRow) => void; onCancel: () => void }) {
  const [continuous, setContinuous] = useState(false)
  const [stockUnit, setStockUnit] = useState("")
  const [usageUnit, setUsageUnit] = useState("")
  const [conversion, setConversion] = useState("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const submit = async () => {
    setError("")
    setSaving(true)
    try {
      const res = await createStockUnitAction(accountId, {
        stockUnit,
        usageUnit: continuous ? usageUnit : stockUnit,
        conversionValue: continuous ? Number(conversion) : 1,
        isContinuousWeight: continuous,
      })
      if (!res.success) { setError(res.message || "Gagal membuat satuan"); return }
      onCreated(res.data)
    } finally { setSaving(false) }
  }

  return (
    <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-4">
      <p className="text-sm font-semibold">Buat satuan stok baru</p>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="radio" name="unitType" checked={continuous} onChange={() => setContinuous(true)} className="accent-indigo-600" />
          Continuous weight (mis. KG → G)
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="radio" name="unitType" checked={!continuous} onChange={() => setContinuous(false)} className="accent-indigo-600" />
          Non continuous weight (mis. butir)
        </label>
      </div>
      {error && <p className="text-sm text-red-600 dark:text-red-400 font-medium">{error}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">{continuous ? "Satuan simpan" : "Satuan"}</label>
          <input
            value={stockUnit}
            onChange={(e) => setStockUnit(e.target.value.toUpperCase())}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit() } }}
            placeholder={continuous ? "Contoh: ONS" : "Contoh: BUTIR"}
            className={fieldClass}
          />
        </div>
        {continuous && (
          <>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Satuan pakai</label>
              <input
                value={usageUnit}
                onChange={(e) => setUsageUnit(e.target.value.toUpperCase())}
                placeholder="Contoh: G"
                className={fieldClass}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Nilai konversi</label>
              <input
                value={conversion}
                onChange={(e) => setConversion(e.target.value)}
                type="number"
                min="1"
                step="any"
                placeholder="Contoh: 1000"
                className={fieldClass}
              />
            </div>
          </>
        )}
      </div>
      {continuous && stockUnit && usageUnit && conversion && (
        <p className="text-xs text-slate-600 dark:text-slate-400">1 {stockUnit} = {conversion} {usageUnit}</p>
      )}
      <div className="flex justify-end gap-3">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-white dark:hover:bg-slate-800 transition-colors">
          Batal
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={saving || !stockUnit || (continuous && (!usageUnit || !conversion || Number(conversion) < 1))}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors flex items-center gap-2"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Satuan
        </button>
      </div>
    </div>
  )
}

interface PurchaseItemRow {
  _id: string
  name: string
  stockUnit: string
  usageUnit: string
  conversionValue: number
  isContinuousWeight: boolean
  hasExpiry: boolean
  averageCostPerUsageUnit: number
  centralUsageQty: number
  centralStockQty: number
  lastPurchaseAt: string | null
}

interface PurchaseRow {
  _id: string
  poNumber: string
  itemName: string
  purchaseDate: string
  supplier: string
  quantity: number
  receivedQuantity: number
  stockUnit: string
  usageQty: number
  unitPrice: number
  costPerUsageUnit: number
  totalCost: number
  hasExpiry: boolean
  previousAverageCost: number
  newAverageCost: number
  expirationDate?: string | null
  notes?: string
  isLatest?: boolean
  isGroupedOrder?: boolean
  receipts?: Array<{
    quantity: number
    receivedAt: string
    expirationDate?: string | null
    notes?: string
  }>
}

interface PurchaseDraftLine {
  key: string
  purchaseItemId: string
  quantity: string
  unitPrice: string
  expirationDate: string
}

const fieldClass = "w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
const labelClass = "text-sm font-semibold text-slate-700 dark:text-slate-300"

export default function PurchasePage() {
  const { accountId } = useGlobalState()
  const [items, setItems] = useState<PurchaseItemRow[]>([])
  const [customUnits, setCustomUnits] = useState<StockUnitRow[]>([])
  const [purchases, setPurchases] = useState<PurchaseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  const [showNewItem, setShowNewItem] = useState(false)
  const [newName, setNewName] = useState("")
  const [newStockUnit, setNewStockUnit] = useState("")
  const [newContinuous, setNewContinuous] = useState(false)
  const [newHasExpiry, setNewHasExpiry] = useState(true)

  const [editingItem, setEditingItem] = useState<PurchaseItemRow | null>(null)
  const [editName, setEditName] = useState("")
  const [editStockUnit, setEditStockUnit] = useState("")
  const [editContinuous, setEditContinuous] = useState(false)
  const [editHasExpiry, setEditHasExpiry] = useState(true)
  const [editError, setEditError] = useState("")

  const [recItemId, setRecItemId] = useState("")
  const [recLines, setRecLines] = useState<PurchaseDraftLine[]>([
    { key: "line-1", purchaseItemId: "", quantity: "", unitPrice: "", expirationDate: "" },
  ])
  const [recSupplier, setRecSupplier] = useState("")
  const [recDate, setRecDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [recNotes, setRecNotes] = useState("")
  const nextLineKey = useRef(1)
  const [saving, setSaving] = useState(false)

  const [editingPurchase, setEditingPurchase] = useState<PurchaseRow | null>(null)
  const [epQuantity, setEpQuantity] = useState("")
  const [epUnitPrice, setEpUnitPrice] = useState("")
  const [epSupplier, setEpSupplier] = useState("")
  const [epDate, setEpDate] = useState("")
  const [epExpiry, setEpExpiry] = useState("")
  const [epNotes, setEpNotes] = useState("")
  const [epError, setEpError] = useState("")

  const [receivingPurchase, setReceivingPurchase] = useState<PurchaseRow | null>(null)
  const [rpQuantity, setRpQuantity] = useState("")
  const [rpDate, setRpDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [rpExpiry, setRpExpiry] = useState("")
  const [rpNotes, setRpNotes] = useState("")
  const [rpError, setRpError] = useState("")

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const [resItems, resUnits] = await Promise.all([
        getPurchaseItemsAction(accountId),
        getStockUnitsAction(accountId),
      ])
      if (resItems.success) setItems(resItems.data)
      else setError(resItems.message || "Terjadi kesalahan")
      if (resUnits.success) setCustomUnits(resUnits.data)
    } catch (e) {
      console.error(e)
      setError("Gagal memuat data purchase")
    } finally {
      setLoading(false)
    }
  }, [accountId])

  useEffect(() => { load() }, [load])

  const loadPurchases = useCallback(async (itemId: string) => {
    if (!accountId || !itemId) { setPurchases([]); return }
    const res = await listPurchasesAction(accountId, itemId)
    if (res.success) setPurchases(res.data)
  }, [accountId])

  const allUnits: UnitOption[] = [
    ...BUILTIN_UNITS,
    ...customUnits.map((u) => ({
      key: `custom:${u._id}`,
      stockUnit: u.stockUnit,
      usageUnit: u.usageUnit,
      conversionValue: u.conversionValue,
      isContinuousWeight: u.isContinuousWeight,
    })),
  ]
  const findUnit = (key: string) => allUnits.find((u) => u.key === key)

  const submitNewItem = async () => {
    if (!accountId) return
    const selectedUnit = findUnit(newStockUnit)
    if (!selectedUnit) { setError("Pilih satuan stok terlebih dahulu."); return }
    setError("")
    setSaving(true)
    try {
      const res = await createPurchaseItemAction(accountId, {
        name: newName,
        stockUnit: selectedUnit.stockUnit,
        stockUnitId: newStockUnit.startsWith("custom:") ? selectedUnit.key.slice(7) : undefined,
        isContinuousWeight: selectedUnit.isContinuousWeight,
        hasExpiry: newHasExpiry,
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setShowNewItem(false)
      setNewName(""); setNewStockUnit(""); setNewContinuous(false); setNewHasExpiry(true)
      await load()
    } finally { setSaving(false) }
  }

  const startEdit = (item: PurchaseItemRow) => {
    const custom = customUnits.find((u) => u.stockUnit === item.stockUnit && u.usageUnit === item.usageUnit)
    setEditingItem(item)
    setEditName(item.name)
    setEditStockUnit(custom ? `custom:${custom._id}` : item.stockUnit)
    setEditContinuous(item.isContinuousWeight)
    setEditHasExpiry(item.hasExpiry)
    setEditError("")
  }

  const submitEdit = async () => {
    if (!accountId || !editingItem) return
    const selectedUnit = findUnit(editStockUnit)
    if (!selectedUnit) { setEditError("Pilih satuan stok terlebih dahulu."); return }
    setEditError("")
    setSaving(true)
    try {
      const res = await updatePurchaseItemAction(accountId, editingItem._id, {
        name: editName,
        stockUnit: selectedUnit.stockUnit,
        stockUnitId: editStockUnit.startsWith("custom:") ? selectedUnit.key.slice(7) : undefined,
        isContinuousWeight: selectedUnit.isContinuousWeight,
        hasExpiry: editHasExpiry,
      })
      if (!res.success) { setEditError(res.message || "Terjadi kesalahan"); return }
      setEditingItem(null)
      await load()
      if (recItemId === editingItem._id) await loadPurchases(editingItem._id)
    } finally { setSaving(false) }
  }

  const submitPurchase = async () => {
    if (!accountId) return
    setError("")
    setSuccessMessage("")
    setSaving(true)
    try {
      const res = await recordPurchaseOrderAction(accountId, {
        items: recLines.map((line) => ({
          purchaseItemId: line.purchaseItemId,
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          expirationDate: line.expirationDate || undefined,
        })),
        supplier: recSupplier,
        purchaseDate: recDate,
        notes: recNotes,
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setSuccessMessage(`PO ${res.data.order.poNumber} berhasil dibuat dengan ${recLines.length} item.`)
      setRecLines([{ key: `line-${++nextLineKey.current}`, purchaseItemId: "", quantity: "", unitPrice: "", expirationDate: "" }])
      setRecNotes("")
      await load()
      await loadPurchases(recItemId)
    } finally { setSaving(false) }
  }

  const openReceiveModal = (purchase: PurchaseRow) => {
    const remaining = Math.max(0, purchase.quantity - (purchase.receivedQuantity || 0))
    setReceivingPurchase(purchase)
    setRpQuantity(String(remaining))
    setRpDate(new Date().toISOString().slice(0, 10))
    setRpExpiry("")
    setRpNotes("")
    setRpError("")
  }

  const submitPartialReceive = async () => {
    if (!accountId || !receivingPurchase) return
    setRpError("")
    setSaving(true)
    try {
      const res = await receivePurchasePartialAction(accountId, receivingPurchase._id, {
        quantity: Number(rpQuantity),
        receivedAt: rpDate,
        expirationDate: rpExpiry || undefined,
        notes: rpNotes,
      })
      if (!res.success) { setRpError(res.message || "Gagal menerima barang."); return }
      setReceivingPurchase(null)
      await load()
      if (recItemId) await loadPurchases(recItemId)
    } finally { setSaving(false) }
  }

  const startEditPurchase = (p: PurchaseRow) => {
    setEditingPurchase(p)
    setEpQuantity(String(p.quantity))
    setEpUnitPrice(String(p.unitPrice))
    setEpSupplier(p.supplier || "")
    setEpDate(new Date(p.purchaseDate).toISOString().slice(0, 10))
    setEpExpiry(p.expirationDate ? new Date(p.expirationDate).toISOString().slice(0, 10) : "")
    setEpNotes(p.notes || "")
    setEpError("")
  }

  const submitEditPurchase = async () => {
    if (!accountId || !editingPurchase) return
    setEpError("")
    setSaving(true)
    try {
      const res = await updatePurchaseRecordAction(accountId, editingPurchase._id, {
        quantity: Number(epQuantity),
        unitPrice: Number(epUnitPrice),
        supplier: epSupplier,
        purchaseDate: epDate,
        expirationDate: epExpiry || undefined,
        notes: epNotes,
      })
      if (!res.success) { setEpError(res.message || "Terjadi kesalahan"); return }
      setEditingPurchase(null)
      await load()
      if (recItemId) await loadPurchases(recItemId)
    } finally { setSaving(false) }
  }

  const updateDraftLine = (key: string, patch: Partial<PurchaseDraftLine>) => {
    setRecLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line))
  }

  if (loading && items.length === 0 && !error) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans w-full">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-400 transition-colors flex items-center">
                <ArrowLeft size={16} className="mr-1" /> Kembali ke Dashboard
              </Link>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">Purchase Order</h1>
            <p className="text-slate-600 dark:text-slate-400 mt-2">Kelola item purchase dan purchase order pusat (HPP diperbarui saat barang diterima).</p>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <button
              onClick={() => setShowNewItem((v) => !v)}
              className="h-10 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold transition-colors flex items-center gap-2 shadow-sm"
            >
              {showNewItem ? <X size={18} /> : <Plus size={18} />}
              {showNewItem ? "Tutup" : "Item Baru"}
            </button>
            <div className="h-14 w-14 bg-gradient-to-tr from-indigo-500 to-purple-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform -rotate-3">
              <Truck size={28} />
            </div>
          </div>
        </header>

        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="p-4 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 rounded-xl text-sm font-medium border border-emerald-200 dark:border-emerald-800">
            {successMessage}
          </div>
        )}

        {showNewItem && (
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
            <h2 className="text-xl font-bold mb-6">Item Purchase Baru</h2>
            <form
              onSubmit={(e) => { e.preventDefault(); submitNewItem() }}
              className="space-y-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <label className={labelClass}>Nama bahan</label>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Contoh: Ayam"
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-2">
                  <label className={labelClass}>Satuan stok</label>
                  <select
                    value={newStockUnit}
                    onChange={(e) => setNewStockUnit(e.target.value)}
                    className={fieldClass}
                  >
                    <option value="" disabled className="dark:bg-slate-900">Pilih satuan stok</option>
                    {BUILTIN_UNITS.map((u) => (
                      <option key={u.key} value={u.key} className="dark:bg-slate-900">{unitLabel(u)}</option>
                    ))}
                    {customUnits.map((u) => (
                      <option key={u._id} value={`custom:${u._id}`} className="dark:bg-slate-900">
                        {unitLabel({ key: u._id, ...u })}
                      </option>
                    ))}
                    <option value="__new__" className="dark:bg-slate-900 font-semibold">+ Buat satuan stok baru…</option>
                  </select>
                </div>
              </div>
              {newStockUnit === "__new__" && (
                <StockUnitBuilder
                  accountId={accountId!}
                  onCreated={(u) => {
                    setCustomUnits((prev) => [...prev, u])
                    setNewStockUnit(`custom:${u._id}`)
                  }}
                  onCancel={() => setNewStockUnit("")}
                />
              )}
              <div className="flex flex-wrap items-center gap-6 text-sm text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newStockUnit.startsWith("custom:") ? !!findUnit(newStockUnit)?.isContinuousWeight : newContinuous}
                    disabled={newStockUnit.startsWith("custom:")}
                    onChange={(e) => setNewContinuous(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  Continuous weight
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newHasExpiry}
                    onChange={(e) => setNewHasExpiry(e.target.checked)}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  Ada kadaluarsa
                </label>
              </div>
              {newStockUnit && newStockUnit !== "__new__" && findUnit(newStockUnit) && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {findUnit(newStockUnit)!.isContinuousWeight
                    ? `1 ${findUnit(newStockUnit)!.stockUnit} = ${findUnit(newStockUnit)!.conversionValue} ${findUnit(newStockUnit)!.usageUnit}`
                    : `Satuan: ${findUnit(newStockUnit)!.stockUnit}`}
                </p>
              )}
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewItem(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || !newName || !newStockUnit || newStockUnit === "__new__"}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 transition-colors flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />} Simpan
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm sm:min-w-[760px]">
              <thead className="bg-slate-100 dark:bg-slate-800/60 text-left text-slate-900 [&_th]:whitespace-nowrap">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nama</th>
                  <th className="px-4 py-3 font-semibold">Satuan stok</th>
                  <th className="px-4 py-3 font-semibold hidden sm:table-cell">Satuan pakai</th>
                  <th className="px-4 py-3 font-semibold hidden sm:table-cell">HPP rata-rata</th>
                  <th className="px-4 py-3 font-semibold">Stok pusat</th>
                  <th className="px-4 py-3 font-semibold hidden sm:table-cell">Pembelian terakhir</th>
                  <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500"><Loader2 className="w-4 h-4 inline animate-spin mr-2" /> Memuat…</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">Belum ada item purchase.</td></tr>
                ) : items.map((it) => (
                  <tr key={it._id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="px-4 py-3 font-medium">{it.name}</td>
                    <td className="px-4 py-3">{it.stockUnit}</td>
                    <td className="px-4 py-3 hidden sm:table-cell">{it.usageUnit}{it.isContinuousWeight ? ` (×${it.conversionValue})` : ""}</td>
                    <td className="px-4 py-3 hidden sm:table-cell">{it.averageCostPerUsageUnit.toLocaleString("id-ID", { maximumFractionDigits: 2 })} / {it.usageUnit}</td>
                    <td className="px-4 py-3">{it.centralStockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {it.stockUnit}</td>
                    <td className="px-4 py-3 hidden sm:table-cell">{it.lastPurchaseAt ? new Date(it.lastPurchaseAt).toLocaleDateString("id-ID") : "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => startEdit(it)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <h2 className="text-xl font-bold flex items-center gap-2"><ClipboardList className="w-5 h-5" /> Buat Purchase Order Pusat</h2>
          <form
            onSubmit={(e) => { e.preventDefault(); submitPurchase() }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className={labelClass}>Tanggal PO</label>
                <input
                  value={recDate}
                  onChange={(e) => setRecDate(e.target.value)}
                  type="date"
                  className={fieldClass}
                />
              </div>
              <div className="space-y-2">
                <label className={labelClass}>Supplier (opsional)</label>
                <input
                  value={recSupplier}
                  onChange={(e) => setRecSupplier(e.target.value)}
                  placeholder="Nama supplier"
                  className={fieldClass}
                />
              </div>
              <div className="space-y-2">
                <label className={labelClass}>Catatan (opsional)</label>
                <input
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  placeholder="Catatan pembelian"
                  className={fieldClass}
                />
              </div>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-bold">Item dalam PO</h3>
                <button
                  type="button"
                  onClick={() => setRecLines((current) => [
                    ...current,
                    { key: `line-${++nextLineKey.current}`, purchaseItemId: "", quantity: "", unitPrice: "", expirationDate: "" },
                  ])}
                  disabled={saving || recLines.length >= 50}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" /> Tambah Item
                </button>
              </div>
              {recLines.map((line, index) => {
                const lineItem = items.find((item) => item._id === line.purchaseItemId)
                return (
                  <div key={line.key} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">Item {index + 1}</span>
                      {recLines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setRecLines((current) => current.filter((entry) => entry.key !== line.key))}
                          disabled={saving}
                          className="inline-flex items-center gap-1 text-sm font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50"
                        >
                          <X className="w-4 h-4" /> Hapus
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2 md:col-span-2">
                        <label className={labelClass}>Item purchase</label>
                        <select
                          value={line.purchaseItemId}
                          onChange={(e) => updateDraftLine(line.key, {
                            purchaseItemId: e.target.value,
                            expirationDate: "",
                          })}
                          className={fieldClass}
                        >
                          <option value="">Pilih item purchase</option>
                          {items.filter((item) =>
                            item._id === line.purchaseItemId ||
                            !recLines.some((other) => other.key !== line.key && other.purchaseItemId === item._id)
                          ).map((item) => (
                            <option key={item._id} value={item._id}>{item.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className={labelClass}>Jumlah ({lineItem?.stockUnit || "satuan"})</label>
                        <input
                          value={line.quantity}
                          onChange={(e) => updateDraftLine(line.key, { quantity: e.target.value })}
                          type="number"
                          min="0"
                          step={lineItem?.isContinuousWeight ? "0.001" : "1"}
                          placeholder="0"
                          className={fieldClass}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className={labelClass}>Harga per {lineItem?.stockUnit || "satuan"}</label>
                        <input
                          value={line.unitPrice}
                          onChange={(e) => updateDraftLine(line.key, { unitPrice: e.target.value })}
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="0"
                          className={fieldClass}
                        />
                      </div>
                      {lineItem?.hasExpiry && (
                        <div className="space-y-2">
                          <label className={labelClass}>Tanggal kadaluarsa</label>
                          <input
                            value={line.expirationDate}
                            onChange={(e) => updateDraftLine(line.key, { expirationDate: e.target.value })}
                            type="date"
                            className={fieldClass}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || recLines.some((line) => !line.purchaseItemId || !line.quantity || line.unitPrice === "")}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 transition-colors flex items-center gap-2 shadow-md"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Buat PO
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="max-w-sm space-y-2">
              <label className={labelClass}>Riwayat PO per item</label>
              <select
                value={recItemId}
                onChange={(e) => { setRecItemId(e.target.value); loadPurchases(e.target.value) }}
                className={fieldClass}
              >
                <option value="">Pilih item untuk melihat riwayat</option>
                {items.map((item) => (
                  <option key={item._id} value={item._id}>{item.name}</option>
                ))}
              </select>
            </div>
          {purchases.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm sm:min-w-[620px]">
                <thead className="bg-slate-100 dark:bg-slate-800/60 text-left text-slate-900 [&_th]:whitespace-nowrap">
                  <tr>
                    <th className="px-4 py-3 font-semibold">PO Number</th>
                    <th className="px-4 py-3 font-semibold">Tanggal</th>
                    <th className="px-4 py-3 font-semibold">Qty</th>
                    <th className="px-4 py-3 font-semibold">Diterima</th>
                    <th className="px-4 py-3 font-semibold">Harga/satuan</th>
                    <th className="px-4 py-3 font-semibold">Total</th>
                    <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p._id} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="px-4 py-3 font-bold">{p.poNumber}</td>
                      <td className="px-4 py-3">{new Date(p.purchaseDate).toLocaleDateString("id-ID")}</td>
                      <td className="px-4 py-3">{p.quantity} {p.stockUnit}</td>
                      <td className="px-4 py-3">{(p.receivedQuantity || 0).toLocaleString("id-ID")} {p.stockUnit}</td>
                      <td className="px-4 py-3">{p.unitPrice.toLocaleString("id-ID")}</td>
                      <td className="px-4 py-3">{p.totalCost.toLocaleString("id-ID")}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          {p.receivedQuantity < p.quantity ? (
                            <button
                              type="button"
                              onClick={() => openReceiveModal(p)}
                              disabled={saving}
                              className="inline-flex items-center justify-center rounded-lg bg-emerald-600 p-2 text-white hover:bg-emerald-700 disabled:opacity-50"
                              title="Terima partial"
                              aria-label={`Terima partial untuk PO ${p.poNumber}`}
                            >
                              <PackageCheck className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : (
                            <span className="self-center text-xs font-semibold text-emerald-700 dark:text-emerald-400">Lengkap</span>
                          )}
                          {p.receivedQuantity === 0 && p.isLatest && !p.isGroupedOrder && (
                            <button
                              type="button"
                              onClick={() => startEditPurchase(p)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </section>

        {receivingPurchase && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold">Terima Penerimaan Partial</h2>
                <button
                  type="button"
                  onClick={() => setReceivingPurchase(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {receivingPurchase.poNumber} · {receivingPurchase.itemName}
                <br />
                Sisa PO: {(receivingPurchase.quantity - (receivingPurchase.receivedQuantity || 0)).toLocaleString("id-ID")} {receivingPurchase.stockUnit}
              </p>
              {rpError && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
                  {rpError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className={labelClass}>Jumlah diterima ({receivingPurchase.stockUnit})</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={rpQuantity}
                    onChange={(e) => setRpQuantity(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-2">
                  <label className={labelClass}>Tanggal penerimaan</label>
                  <input
                    type="date"
                    value={rpDate}
                    onChange={(e) => setRpDate(e.target.value)}
                    className={fieldClass}
                  />
                </div>
                {receivingPurchase.hasExpiry && (
                  <div className="space-y-2">
                    <label className={labelClass}>Tanggal kadaluarsa</label>
                    <input
                      type="date"
                      value={rpExpiry}
                      onChange={(e) => setRpExpiry(e.target.value)}
                      required
                      className={fieldClass}
                    />
                  </div>
                )}
                <div className="space-y-2 sm:col-span-2">
                  <label className={labelClass}>Catatan penerimaan</label>
                  <input
                    value={rpNotes}
                    onChange={(e) => setRpNotes(e.target.value)}
                    placeholder="Contoh: diterima dari ekspedisi"
                    className={fieldClass}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setReceivingPurchase(null)}
                  className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={submitPartialReceive}
                  disabled={saving || !rpQuantity || Number(rpQuantity) <= 0 || (receivingPurchase.hasExpiry && !rpExpiry)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold disabled:opacity-50 flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />} Terima Barang
                </button>
              </div>
            </div>
          </div>
        )}

        {editingPurchase && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold flex items-center gap-2"><Pencil className="w-5 h-5" /> Edit Catatan Pembelian</h2>
                <button
                  type="button"
                  onClick={() => setEditingPurchase(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {editingPurchase.itemName} — ubah detail PO sebelum barang diterima.
              </p>
              {epError && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
                  {epError}
                </div>
              )}
              <form
                onSubmit={(e) => { e.preventDefault(); submitEditPurchase() }}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className={labelClass}>Jumlah ({editingPurchase.stockUnit})</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={epQuantity}
                      onChange={(e) => setEpQuantity(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className={labelClass}>Harga per {editingPurchase.stockUnit}</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={epUnitPrice}
                      onChange={(e) => setEpUnitPrice(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className={labelClass}>Tanggal PO</label>
                    <input
                      type="date"
                      value={epDate}
                      onChange={(e) => setEpDate(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className={labelClass}>Tanggal kadaluarsa</label>
                    <input
                      type="date"
                      value={epExpiry}
                      onChange={(e) => setEpExpiry(e.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className={labelClass}>Supplier</label>
                  <input
                    value={epSupplier}
                    onChange={(e) => setEpSupplier(e.target.value)}
                    placeholder="Nama supplier"
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-2">
                  <label className={labelClass}>Catatan</label>
                  <input
                    value={epNotes}
                    onChange={(e) => setEpNotes(e.target.value)}
                    placeholder="Catatan pembelian"
                    className={fieldClass}
                  />
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingPurchase(null)}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !epQuantity || !epUnitPrice || !epDate}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 transition-colors flex items-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Perubahan
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {editingItem && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold flex items-center gap-2"><Pencil className="w-5 h-5" /> Edit Item Purchase</h2>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label="Tutup"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {editError && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
                  {editError}
                </div>
              )}
              <form
                onSubmit={(e) => { e.preventDefault(); submitEdit() }}
                className="space-y-5"
              >
                <div className="space-y-2">
                  <label className={labelClass}>Nama bahan</label>
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Contoh: Ayam"
                    className={fieldClass}
                  />
                </div>
                <div className="space-y-2">
                  <label className={labelClass}>Satuan stok</label>
                  <select
                    value={editStockUnit}
                    onChange={(e) => setEditStockUnit(e.target.value)}
                    className={fieldClass}
                  >
                    {editStockUnit && editStockUnit !== "__new__" && !findUnit(editStockUnit) && (
                      <option value={editStockUnit} className="dark:bg-slate-900">{editStockUnit}</option>
                    )}
                    {BUILTIN_UNITS.map((u) => (
                      <option key={u.key} value={u.key} className="dark:bg-slate-900">{unitLabel(u)}</option>
                    ))}
                    {customUnits.map((u) => (
                      <option key={u._id} value={`custom:${u._id}`} className="dark:bg-slate-900">
                        {unitLabel({ key: u._id, ...u })}
                      </option>
                    ))}
                    <option value="__new__" className="dark:bg-slate-900 font-semibold">+ Buat satuan stok baru…</option>
                  </select>
                  {editStockUnit === "__new__" && (
                    <StockUnitBuilder
                      accountId={accountId!}
                      onCreated={(u) => {
                        setCustomUnits((prev) => [...prev, u])
                        setEditStockUnit(`custom:${u._id}`)
                        setEditContinuous(u.isContinuousWeight)
                      }}
                      onCancel={() => setEditStockUnit(editingItem?.stockUnit || "")}
                    />
                  )}
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Satuan hanya bisa diubah jika item belum memiliki riwayat pembelian atau stok.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-6 text-sm text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editStockUnit.startsWith("custom:") ? !!findUnit(editStockUnit)?.isContinuousWeight : editContinuous}
                      disabled={editStockUnit.startsWith("custom:")}
                      onChange={(e) => setEditContinuous(e.target.checked)}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    Continuous weight
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editHasExpiry}
                      onChange={(e) => setEditHasExpiry(e.target.checked)}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    Ada kadaluarsa
                  </label>
                </div>
                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !editName || !editStockUnit || editStockUnit === "__new__"}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 transition-colors flex items-center gap-2"
                  >
                    {saving && <Loader2 className="w-4 h-4 animate-spin" />} Simpan Perubahan
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
