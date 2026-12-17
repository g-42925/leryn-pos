"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Truck, Loader2, Plus, ClipboardList, ArrowLeft, X } from "lucide-react"
import useGlobalState from "@/store/global"
import { createPurchaseItemAction, getPurchaseItemsAction, listPurchasesAction, recordPurchaseAction } from "@/app/actions/purchase"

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
  itemName: string
  purchaseDate: string
  supplier: string
  invoiceNumber: string
  quantity: number
  stockUnit: string
  usageQty: number
  unitPrice: number
  costPerUsageUnit: number
  totalCost: number
  previousAverageCost: number
  newAverageCost: number
}

const fieldClass = "w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
const labelClass = "text-sm font-semibold text-slate-700 dark:text-slate-300"

export default function PurchasePage() {
  const { accountId } = useGlobalState()
  const [items, setItems] = useState<PurchaseItemRow[]>([])
  const [purchases, setPurchases] = useState<PurchaseRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [showNewItem, setShowNewItem] = useState(false)
  const [newName, setNewName] = useState("")
  const [newStockUnit, setNewStockUnit] = useState("")
  const [newContinuous, setNewContinuous] = useState(false)
  const [newHasExpiry, setNewHasExpiry] = useState(true)

  const [recItemId, setRecItemId] = useState("")
  const [recQuantity, setRecQuantity] = useState("")
  const [recUnitPrice, setRecUnitPrice] = useState("")
  const [recSupplier, setRecSupplier] = useState("")
  const [recInvoice, setRecInvoice] = useState("")
  const [recDate, setRecDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [recExpiry, setRecExpiry] = useState("")
  const [recNotes, setRecNotes] = useState("")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    try {
      const resItems = await getPurchaseItemsAction(accountId)
      if (resItems.success) setItems(resItems.data)
      else setError(resItems.message || "Terjadi kesalahan")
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

  const submitNewItem = async () => {
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await createPurchaseItemAction(accountId, {
        name: newName,
        stockUnit: newStockUnit,
        isContinuousWeight: newContinuous,
        hasExpiry: newHasExpiry,
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setShowNewItem(false)
      setNewName(""); setNewStockUnit(""); setNewContinuous(false); setNewHasExpiry(true)
      await load()
    } finally { setSaving(false) }
  }

  const submitPurchase = async () => {
    if (!accountId || !recItemId) return
    setError("")
    setSaving(true)
    try {
      const res = await recordPurchaseAction(accountId, {
        purchaseItemId: recItemId,
        quantity: Number(recQuantity),
        unitPrice: Number(recUnitPrice),
        supplier: recSupplier,
        invoiceNumber: recInvoice,
        purchaseDate: recDate,
        expirationDate: recExpiry || undefined,
        notes: recNotes,
      })
      if (!res.success) { setError(res.message || "Terjadi kesalahan"); return }
      setRecQuantity(""); setRecUnitPrice(""); setRecInvoice(""); setRecNotes(""); setRecExpiry("")
      await load()
      await loadPurchases(recItemId)
    } finally { setSaving(false) }
  }

  const recItem = items.find((i) => i._id === recItemId)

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
        <header className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors flex items-center">
                <ArrowLeft size={16} className="mr-1" /> Kembali ke Dashboard
              </Link>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight">Purchase</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Kelola item purchase dan catat pembelian pusat (HPP harga rata-rata).</p>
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
                    {["KG", "L", "M", "PCS", "PACK", "BOX"].map((u) => (
                      <option key={u} value={u} className="dark:bg-slate-900">{u}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-6 text-sm text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newContinuous}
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
              {newContinuous && newStockUnit && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Satuan pakai otomatis: {newStockUnit} → {newStockUnit === "KG" ? "G" : newStockUnit === "L" ? "ML" : newStockUnit === "M" ? "CM" : "-"} (×{newStockUnit === "KG" ? 1000 : newStockUnit === "L" ? 1000 : newStockUnit === "M" ? 100 : 1})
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
                  disabled={saving || !newName || !newStockUnit}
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
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Nama</th>
                  <th className="px-4 py-3 font-semibold">Satuan stok</th>
                  <th className="px-4 py-3 font-semibold">Satuan pakai</th>
                  <th className="px-4 py-3 font-semibold">HPP rata-rata</th>
                  <th className="px-4 py-3 font-semibold">Stok pusat</th>
                  <th className="px-4 py-3 font-semibold">Pembelian terakhir</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500"><Loader2 className="w-4 h-4 inline animate-spin mr-2" /> Memuat…</td></tr>
                ) : items.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">Belum ada item purchase.</td></tr>
                ) : items.map((it) => (
                  <tr key={it._id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="px-4 py-3 font-medium">{it.name}</td>
                    <td className="px-4 py-3">{it.stockUnit}</td>
                    <td className="px-4 py-3">{it.usageUnit}{it.isContinuousWeight ? " (continuous)" : ""}</td>
                    <td className="px-4 py-3">{it.averageCostPerUsageUnit.toLocaleString("id-ID", { maximumFractionDigits: 2 })} / {it.usageUnit}</td>
                    <td className="px-4 py-3">{it.centralStockQty.toLocaleString("id-ID", { maximumFractionDigits: 3 })} {it.stockUnit}</td>
                    <td className="px-4 py-3">{it.lastPurchaseAt ? new Date(it.lastPurchaseAt).toLocaleDateString("id-ID") : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <h2 className="text-xl font-bold flex items-center gap-2"><ClipboardList className="w-5 h-5" /> Catat Pembelian</h2>
          <form
            onSubmit={(e) => { e.preventDefault(); submitPurchase() }}
            className="space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="space-y-2 md:col-span-3">
                <label className={labelClass}>Item purchase</label>
                <select
                  value={recItemId}
                  onChange={(e) => { setRecItemId(e.target.value); loadPurchases(e.target.value) }}
                  className={fieldClass}
                >
                  <option value="" disabled className="dark:bg-slate-900">Pilih item purchase</option>
                  {items.map((i) => (
                    <option key={i._id} value={i._id} className="dark:bg-slate-900">{i.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <label className={labelClass}>Jumlah ({recItem?.stockUnit || "satuan"})</label>
                <input
                  value={recQuantity}
                  onChange={(e) => setRecQuantity(e.target.value)}
                  type="number"
                  min="0"
                  step={recItem?.isContinuousWeight ? "0.001" : "1"}
                  placeholder="0"
                  className={fieldClass}
                />
              </div>
              <div className="space-y-2">
                <label className={labelClass}>Harga per {recItem?.stockUnit || "satuan"}</label>
                <input
                  value={recUnitPrice}
                  onChange={(e) => setRecUnitPrice(e.target.value)}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  className={fieldClass}
                />
              </div>
              <div className="space-y-2">
                <label className={labelClass}>Tanggal pembelian</label>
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
                <label className={labelClass}>No. invoice (opsional)</label>
                <input
                  value={recInvoice}
                  onChange={(e) => setRecInvoice(e.target.value)}
                  placeholder="Contoh: INV-001"
                  className={fieldClass}
                />
              </div>
              {recItem?.hasExpiry ? (
                <div className="space-y-2">
                  <label className={labelClass}>Tanggal kadaluarsa</label>
                  <input
                    value={recExpiry}
                    onChange={(e) => setRecExpiry(e.target.value)}
                    type="date"
                    className={fieldClass}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <label className={labelClass}>Tanggal kadaluarsa</label>
                  <div className="w-full px-4 py-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-slate-400 text-sm">
                    Item ini tidak memakai kadaluarsa
                  </div>
                </div>
              )}
              <div className="space-y-2 md:col-span-2">
                <label className={labelClass}>Catatan (opsional)</label>
                <input
                  value={recNotes}
                  onChange={(e) => setRecNotes(e.target.value)}
                  placeholder="Catatan pembelian"
                  className={fieldClass}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || !recItemId || !recQuantity || !recUnitPrice}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold disabled:opacity-50 transition-colors flex items-center gap-2 shadow-md"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />} Catat Pembelian
              </button>
            </div>
          </form>

          {purchases.length > 0 && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Tanggal</th>
                    <th className="px-4 py-3 font-semibold">Qty</th>
                    <th className="px-4 py-3 font-semibold">Harga/satuan</th>
                    <th className="px-4 py-3 font-semibold">Total</th>
                    <th className="px-4 py-3 font-semibold">HPP lama → baru</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((p) => (
                    <tr key={p._id} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="px-4 py-3">{new Date(p.purchaseDate).toLocaleDateString("id-ID")}</td>
                      <td className="px-4 py-3">{p.quantity} {p.stockUnit}</td>
                      <td className="px-4 py-3">{p.unitPrice.toLocaleString("id-ID")}</td>
                      <td className="px-4 py-3">{p.totalCost.toLocaleString("id-ID")}</td>
                      <td className="px-4 py-3">{p.previousAverageCost.toLocaleString("id-ID", { maximumFractionDigits: 2 })} → {p.newAverageCost.toLocaleString("id-ID", { maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}
