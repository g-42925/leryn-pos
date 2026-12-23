"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { ArrowLeft, CookingPot, Loader2, Pencil, Plus, RefreshCw, Trash2, X } from "lucide-react"
import useGlobalState from "@/store/global"
import {
  addPreparedIngredientAction,
  deletePreparedIngredientAction,
  getPreparedIngredientsAction,
  getPurchaseReferenceOptionsAction,
  updatePreparedIngredientAction,
} from "@/app/actions/prepared-ingredients"
import {
  computePreparedCostPerUsageUnit,
  computePreparedIngredientCost,
  getPreparedUnitDefaults,
} from "@/lib/prepared-ingredient"

interface PreparedIngredient {
  _id: string
  name: string
  unit: string
  usageUnit: string
  conversionValue: number
  price: number
  yieldPercent?: number
  sourcePurchaseItemId?: string | null
  sourcePurchaseItem?: { _id: string; name: string; usageUnit: string; averageCostPerUsageUnit: number } | null
}

interface PurchaseReferenceOption {
  _id: string
  name: string
  usageUnit: string
  stockUnit?: string
  averageCostPerUsageUnit?: number
}

interface FormState {
  name: string
  unit: string
  usageUnit: string
  conversionValue: string
  price: string
  yieldPercent: string
  sourcePurchaseItemId: string
}

const EMPTY_FORM: FormState = {
  name: "",
  unit: "",
  usageUnit: "",
  conversionValue: "",
  price: "",
  yieldPercent: "100",
  sourcePurchaseItemId: "",
}

const UNIT_SUGGESTIONS = ["KG", "L", "M", "PCS", "PACK", "BOX"]

function formatNumber(value: number) {
  return value.toLocaleString("id-ID", { maximumFractionDigits: 4 })
}

function formatRupiah(value: number) {
  return `Rp${value.toLocaleString("id-ID", { maximumFractionDigits: 2 })}`
}

export default function PreparedIngredientsPage() {
  const { accountId } = useGlobalState()
  const [items, setItems] = useState<PreparedIngredient[]>([])
  const [purchaseOptions, setPurchaseOptions] = useState<PurchaseReferenceOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [exampleQty, setExampleQty] = useState("200")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<FormState>(EMPTY_FORM)

  const load = useCallback(async () => {
    if (!accountId) return
    setLoading(true)
    setError("")
    try {
      const [res, optionsRes] = await Promise.all([
        getPreparedIngredientsAction(accountId),
        getPurchaseReferenceOptionsAction(accountId),
      ])
      if (!res.success) {
        setError(res.message || "Gagal memuat bahan siap pakai")
        return
      }
      setItems(res.data as PreparedIngredient[])
      if (optionsRes.success) {
        setPurchaseOptions(optionsRes.data as PurchaseReferenceOption[])
      }
    } catch (e) {
      console.error(e)
      setError("Gagal memuat bahan siap pakai")
    } finally {
      setLoading(false)
    }
  }, [accountId])

  useEffect(() => {
    load()
  }, [load])

  const applyUnitDefaults = (formState: FormState, unit: string): FormState => {
    const defaults = getPreparedUnitDefaults(unit)
    if (!defaults) return { ...formState, unit }
    return {
      ...formState,
      unit,
      usageUnit: defaults.usageUnit,
      conversionValue: String(defaults.conversionValue),
    }
  }

  const referenceById = useMemo(
    () => new Map(purchaseOptions.map((o) => [o._id, o])),
    [purchaseOptions]
  )
  const selectedReference = form.sourcePurchaseItemId
    ? referenceById.get(form.sourcePurchaseItemId) || null
    : null

  const previewCost = useMemo(() => computePreparedCostPerUsageUnit(Number(form.price)), [form.price])

  const hasPreview = Boolean(form.unit && form.usageUnit && form.price !== "")
  const exampleCost = useMemo(
    () => computePreparedIngredientCost(Number(form.price), Number(exampleQty)),
    [form.price, exampleQty]
  )

  const submitAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await addPreparedIngredientAction(accountId, {
        name: form.name,
        unit: form.unit,
        usageUnit: form.usageUnit,
        conversionValue: Number(form.conversionValue),
        price: Number(form.price),
        yieldPercent: Number(form.yieldPercent),
        sourcePurchaseItemId: form.sourcePurchaseItemId || null,
      })
      if (!res.success) {
        setError(res.message || "Gagal menyimpan bahan siap pakai")
        return
      }
      setForm(EMPTY_FORM)
      await load()
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (item: PreparedIngredient) => {
    setEditingId(item._id)
    setEditForm({
      name: item.name,
      unit: item.unit,
      usageUnit: item.usageUnit,
      conversionValue: String(item.conversionValue),
      price: String(item.price),
      yieldPercent: String(item.yieldPercent ?? 100),
      sourcePurchaseItemId: item.sourcePurchaseItemId || "",
    })
  }

  const submitEdit = async (itemId: string) => {
    if (!accountId) return
    setError("")
    setSaving(true)
    try {
      const res = await updatePreparedIngredientAction(accountId, itemId, {
        name: editForm.name,
        unit: editForm.unit,
        usageUnit: editForm.usageUnit,
        conversionValue: Number(editForm.conversionValue),
        price: Number(editForm.price),
        yieldPercent: Number(editForm.yieldPercent),
        sourcePurchaseItemId: editForm.sourcePurchaseItemId || null,
      })
      if (!res.success) {
        setError(res.message || "Gagal memperbarui bahan siap pakai")
        return
      }
      setEditingId(null)
      setEditForm(EMPTY_FORM)
      await load()
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item: PreparedIngredient) => {
    if (!accountId) return
    if (!window.confirm(`Hapus bahan siap pakai "${item.name}"?`)) return
    setError("")
    try {
      const res = await deletePreparedIngredientAction(accountId, item._id)
      if (!res.success) {
        setError(res.message || "Gagal menghapus bahan siap pakai")
        return
      }
      await load()
    } catch (e) {
      console.error(e)
      setError("Gagal menghapus bahan siap pakai")
    }
  }

  const fieldClass =
    "w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:ring-2 focus:ring-teal-500 outline-none transition-all min-h-11"
  const labelClass = "block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-4 sm:p-10 w-full">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <Link
              href="/admin-dashboard"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400 transition-colors min-h-11"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali
            </Link>
            <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2 mt-2">
              <CookingPot className="w-7 h-7 text-teal-600 dark:text-teal-400" /> Prepared Ingredients
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-2xl">
              Bahan siap pakai atau setengah jadi dengan HPP tetap, seperti nasi matang dari beras. Harga diisi per satuan pakai (mis. Rp300 per gram), dibantu HPP terkini bahan mentah dari Purchase.
            </p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors min-h-11"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Muat ulang
          </button>
        </div>

        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <form
            onSubmit={submitAdd}
            className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4 h-fit"
          >
            <h2 className="text-lg font-bold flex items-center gap-2">
              <Plus className="w-5 h-5 text-teal-600 dark:text-teal-400" /> Tambah Bahan Siap Pakai
            </h2>

            <div>
              <label htmlFor="prep-name" className={labelClass}>Nama bahan</label>
              <input
                id="prep-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Mis. Nasi matang"
                required
                className={fieldClass}
              />
            </div>

            <div>
              <label htmlFor="prep-unit" className={labelClass}>Satuan stok</label>
              <input
                id="prep-unit"
                list="prep-unit-options"
                value={form.unit}
                onChange={(e) => setForm(applyUnitDefaults(form, e.target.value))}
                placeholder="Mis. KG"
                required
                className={fieldClass}
              />
              <datalist id="prep-unit-options">
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                Satuan yang sudah pasti otomatis mengisi satuan pakai dan faktor konversi.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor="prep-usage-unit" className={labelClass}>Satuan pakai</label>
                <input
                  id="prep-usage-unit"
                  value={form.usageUnit}
                  onChange={(e) => setForm({ ...form, usageUnit: e.target.value })}
                  placeholder="Mis. G"
                  required
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="prep-factor" className={labelClass}>Faktor konversi</label>
                <input
                  id="prep-factor"
                  type="number"
                  min="0.000001"
                  step="any"
                  value={form.conversionValue}
                  onChange={(e) => setForm({ ...form, conversionValue: e.target.value })}
                  placeholder="Mis. 1000"
                  required
                  className={fieldClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="prep-source" className={labelClass}>Bahan mentah acuan (opsional)</label>
              <select
                id="prep-source"
                value={form.sourcePurchaseItemId}
                onChange={(e) => setForm({ ...form, sourcePurchaseItemId: e.target.value })}
                className={fieldClass}
              >
                <option value="">Tanpa acuan</option>
                {purchaseOptions.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.name} — HPP {formatRupiah(Number(o.averageCostPerUsageUnit) || 0)}/{o.usageUnit}
                  </option>
                ))}
              </select>
              {selectedReference ? (
                <p className="text-xs text-teal-700 dark:text-teal-400 mt-1.5 tabular-nums">
                  HPP saat ini {selectedReference.name}:{" "}
                  <span className="font-semibold">
                    {formatRupiah(Number(selectedReference.averageCostPerUsageUnit) || 0)}
                  </span>{" "}
                  / {selectedReference.usageUnit}. Tentukan harga di atas nilai ini.
                </p>
              ) : purchaseOptions.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                  Belum ada item purchase aktif untuk dijadikan acuan.
                </p>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                  Pilih bahan mentah (mis. beras) untuk melihat HPP terkini dari Purchase.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="prep-price" className={labelClass}>
                Harga per {form.usageUnit ? form.usageUnit.toUpperCase() : "satuan pakai"} (Rp)
              </label>
              <input
                id="prep-price"
                type="number"
                min="0"
                step="any"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                placeholder="Mis. 300"
                required
                className={fieldClass}
              />
            </div>

            <div>
              <label htmlFor="prep-yield" className={labelClass}>Yield konversi (%)</label>
              <input
                id="prep-yield"
                type="number"
                min="0.000001"
                step="any"
                value={form.yieldPercent}
                onChange={(e) => setForm({ ...form, yieldPercent: e.target.value })}
                placeholder="Mis. 200"
                required
                className={fieldClass}
              />
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                Hasil prepared dari raw: mis. 1 kg beras menjadi 2 kg nasi = 200%.
              </p>
            </div>

            {hasPreview && (
              <div className="rounded-xl bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800 p-4 space-y-2 text-sm">
                <p className="font-semibold text-teal-800 dark:text-teal-300">
                  1 {form.unit.toUpperCase()} = {formatNumber(Number(form.conversionValue))} {form.usageUnit.toUpperCase()}
                </p>
                <p className="text-teal-700 dark:text-teal-400">
                  Harga per {form.usageUnit.toUpperCase()}:{" "}
                  <span className="font-semibold tabular-nums">{formatRupiah(previewCost)}</span>
                </p>
                <div className="flex items-center gap-2 pt-1 text-teal-700 dark:text-teal-400">
                  <span>Contoh pakai</span>
                  <input
                    aria-label="Contoh jumlah pemakaian"
                    type="number"
                    min="0"
                    step="any"
                    value={exampleQty}
                    onChange={(e) => setExampleQty(e.target.value)}
                    className="w-24 px-2 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 tabular-nums outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <span>{form.usageUnit.toUpperCase()} =</span>
                  <span className="font-semibold tabular-nums">{formatRupiah(exampleCost)}</span>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || !accountId}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 active:bg-teal-800 text-white px-5 py-3 text-sm font-semibold disabled:opacity-50 transition-colors min-h-11 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-500"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Simpan Bahan
            </button>
          </form>

          <div className="lg:col-span-3 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Daftar Bahan Siap Pakai</h2>
              <span className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">{items.length} item</span>
            </div>

            {loading ? (
              <div className="space-y-3" aria-label="Memuat daftar bahan">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 animate-pulse space-y-3">
                    <div className="h-5 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
                    <div className="h-4 w-64 bg-slate-200 dark:bg-slate-800 rounded" />
                  </div>
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2">
                <CookingPot className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="font-semibold">Belum ada bahan siap pakai</p>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Tambahkan bahan pertamamu di form, misalnya nasi matang dari beras.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {items.map((item) => {
                  const pricePerUsage = computePreparedCostPerUsageUnit(item.price)
                  const ref = item.sourcePurchaseItem
                    ? item.sourcePurchaseItem
                    : item.sourcePurchaseItemId
                      ? referenceById.get(item.sourcePurchaseItemId)
                      : undefined
                  const editRef = editForm.sourcePurchaseItemId
                    ? referenceById.get(editForm.sourcePurchaseItemId)
                    : undefined
                  const isEditing = editingId === item._id
                  return (
                    <div
                      key={item._id}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm"
                    >
                      {isEditing ? (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="font-bold">Edit {item.name}</h3>
                            <button
                              type="button"
                              onClick={() => { setEditingId(null); setEditForm(EMPTY_FORM) }}
                              aria-label="Batal edit"
                              className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                              <label htmlFor={`edit-name-${item._id}`} className={labelClass}>Nama bahan</label>
                              <input
                                id={`edit-name-${item._id}`}
                                value={editForm.name}
                                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-unit-${item._id}`} className={labelClass}>Satuan stok</label>
                              <input
                                id={`edit-unit-${item._id}`}
                                list="prep-unit-options"
                                value={editForm.unit}
                                onChange={(e) => setEditForm(applyUnitDefaults(editForm, e.target.value))}
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-usage-${item._id}`} className={labelClass}>Satuan pakai</label>
                              <input
                                id={`edit-usage-${item._id}`}
                                value={editForm.usageUnit}
                                onChange={(e) => setEditForm({ ...editForm, usageUnit: e.target.value })}
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-factor-${item._id}`} className={labelClass}>Faktor konversi</label>
                              <input
                                id={`edit-factor-${item._id}`}
                                type="number"
                                min="0.000001"
                                step="any"
                                value={editForm.conversionValue}
                                onChange={(e) => setEditForm({ ...editForm, conversionValue: e.target.value })}
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-price-${item._id}`} className={labelClass}>
                                Harga per {editForm.usageUnit.toUpperCase() || "satuan pakai"} (Rp)
                              </label>
                              <input
                                id={`edit-price-${item._id}`}
                                type="number"
                                min="0"
                                step="any"
                                value={editForm.price}
                                onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                                className={fieldClass}
                              />
                            </div>
                            <div>
                              <label htmlFor={`edit-yield-${item._id}`} className={labelClass}>
                                Yield konversi (%)
                              </label>
                              <input
                                id={`edit-yield-${item._id}`}
                                type="number"
                                min="0.000001"
                                step="any"
                                value={editForm.yieldPercent}
                                onChange={(e) => setEditForm({ ...editForm, yieldPercent: e.target.value })}
                                className={fieldClass}
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label htmlFor={`edit-source-${item._id}`} className={labelClass}>
                                Bahan mentah acuan (opsional)
                              </label>
                              <select
                                id={`edit-source-${item._id}`}
                                value={editForm.sourcePurchaseItemId}
                                onChange={(e) => setEditForm({ ...editForm, sourcePurchaseItemId: e.target.value })}
                                className={fieldClass}
                              >
                                <option value="">Tanpa acuan</option>
                                {purchaseOptions.map((o) => (
                                  <option key={o._id} value={o._id}>
                                    {o.name} — HPP {formatRupiah(Number(o.averageCostPerUsageUnit) || 0)}/{o.usageUnit}
                                  </option>
                                ))}
                              </select>
                              {editRef && (
                                <p className="text-xs text-teal-700 dark:text-teal-400 mt-1.5 tabular-nums">
                                  HPP saat ini {editRef.name}:{" "}
                                  <span className="font-semibold">
                                    {formatRupiah(Number(editRef.averageCostPerUsageUnit) || 0)}
                                  </span>{" "}
                                  / {editRef.usageUnit}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-3">
                            <button
                              type="button"
                              onClick={() => submitEdit(item._id)}
                              disabled={saving}
                              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50 transition-colors min-h-11"
                            >
                              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                              Simpan Perubahan
                            </button>
                            <button
                              type="button"
                              onClick={() => { setEditingId(null); setEditForm(EMPTY_FORM) }}
                              className="inline-flex items-center rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-11"
                            >
                              Batal
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                          <div className="space-y-1.5">
                            <h3 className="font-bold text-base">{item.name}</h3>
                            <p className="text-sm text-slate-600 dark:text-slate-300 tabular-nums">
                              1 {item.unit} = {formatNumber(item.conversionValue)} {item.usageUnit} · Harga {formatRupiah(pricePerUsage)} / {item.usageUnit}
                            </p>
                            <p className="text-sm text-teal-700 dark:text-teal-400 tabular-nums">
                              HPP <span className="font-semibold">{formatRupiah(pricePerUsage)}</span> / {item.usageUnit}
                            </p>
                            {ref && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                                HPP acuan {ref.name} saat ini: {formatRupiah(Number(ref.averageCostPerUsageUnit) || 0)} / {ref.usageUnit}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-11"
                            >
                              <Pencil className="w-4 h-4" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              aria-label={`Hapus ${item.name}`}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900 px-3 py-2.5 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors min-h-11"
                            >
                              <Trash2 className="w-4 h-4" /> Hapus
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
