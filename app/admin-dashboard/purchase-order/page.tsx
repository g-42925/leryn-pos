"use client"

import { useCallback, useEffect, useState } from "react"
import { Truck, Loader2, Plus, Trash2, PackageCheck, X } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getBranchInventoryItemsAction } from "@/app/actions/manage-recipe"
import {
  listPurchaseOrdersAction,
  createPurchaseOrderAction,
  receivePurchaseOrderAction,
  cancelPurchaseOrderAction,
} from "@/app/actions/inventory-admin"

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600",
  ordered: "bg-sky-50 text-sky-700",
  received: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-red-50 text-red-600",
}

const rupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

interface Row {
  inventoryItemId: string
  quantity: number
  unitCost: number
  expirationDate: string
}

export default function PurchaseOrderPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === "superadmin"

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  const [items, setItems] = useState<any[]>([])
  const [orders, setOrders] = useState<any[]>([])
  const [supplier, setSupplier] = useState("")
  const [notes, setNotes] = useState("")
  const [rows, setRows] = useState<Row[]>([{ inventoryItemId: "", quantity: 1, unitCost: 0, expirationDate: "" }])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!hasHydrated || !accountId) return
    getBranchesAction(accountId).then((res: any) => {
      if (!res.success) return
      setBranches(res.data || [])
      const initial = isSuperadmin ? res.data?.[0]?._id : userBranch
      if (initial) setBranchId(initial)
    })
  }, [accountId, hasHydrated, isSuperadmin, userBranch])

  const load = useCallback(async () => {
    if (!accountId || !branchId) return
    setLoading(true)
    const [poRes, itemRes]: any[] = await Promise.all([
      listPurchaseOrdersAction(accountId, branchId),
      getBranchInventoryItemsAction(branchId, accountId),
    ])
    if (poRes.success) setOrders(poRes.data)
    else setMessage({ ok: false, text: poRes.message })
    if (itemRes?.success) setItems(itemRes.data || [])
    setLoading(false)
  }, [accountId, branchId])

  useEffect(() => {
    load()
  }, [load])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage(null)
    const payloadItems = rows.filter((r) => r.inventoryItemId && r.quantity > 0)
    if (payloadItems.length === 0) {
      setMessage({ ok: false, text: "Pilih minimal satu item." })
      return
    }
    setSaving(true)
    const res: any = await createPurchaseOrderAction(accountId, branchId, {
      supplier,
      notes,
      items: payloadItems,
    })
    setSaving(false)
    if (!res.success) {
      setMessage({ ok: false, text: res.message })
      return
    }
    setMessage({ ok: true, text: `PO ${res.data.poNumber} dibuat.` })
    setRows([{ inventoryItemId: "", quantity: 1, unitCost: 0, expirationDate: "" }])
    setSupplier("")
    setNotes("")
    load()
  }

  const receive = async (id: string) => {
    const res: any = await receivePurchaseOrderAction(accountId, branchId, id)
    if (res.success) {
      setMessage({
        ok: res.data.errors.length === 0,
        text: res.data.errors.length === 0
          ? "Barang diterima, stok sudah diperbarui."
          : `Sebagian gagal: ${res.data.errors.join("; ")}`,
      })
    } else {
      setMessage({ ok: false, text: res.message })
    }
    load()
  }

  const cancel = async (id: string) => {
    const res: any = await cancelPurchaseOrderAction(accountId, branchId, id)
    if (!res.success) setMessage({ ok: false, text: res.message })
    load()
  }

  if (!hasHydrated) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <Truck className="text-teal-600" /> Purchase Order
          </h1>
          <p className="text-sm text-slate-500 mt-1">Pesan bahan baku ke supplier; stok bertambah saat PO diterima.</p>
        </div>
        {isSuperadmin && branches.length > 0 && (
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold"
          >
            {branches.map((b) => (
              <option key={b._id} value={b._id}>{b.name}</option>
            ))}
          </select>
        )}
      </div>

      {message && (
        <p className={`rounded-xl px-4 py-3 text-sm font-semibold ${message.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-600"}`}>
          {message.text}
        </p>
      )}

      <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-wrap gap-3">
          <input
            value={supplier}
            onChange={(e) => setSupplier(e.target.value)}
            placeholder="Supplier"
            className="min-w-[200px] flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Catatan PO"
            className="min-w-[200px] flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
        </div>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={index} className="flex flex-wrap items-center gap-2">
              <select
                value={row.inventoryItemId}
                onChange={(e) => {
                  const next = [...rows]
                  next[index].inventoryItemId = e.target.value
                  const item = items.find((i) => String(i._id) === e.target.value)
                  if (item) next[index].unitCost = item.costPerUsageUnit || 0
                  setRows(next)
                }}
                className="min-w-[180px] flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Pilih bahan…</option>
                {items.map((item) => (
                  <option key={item._id} value={item._id}>
                    {item.name} ({item.stockUnit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0.0001}
                step="any"
                value={row.quantity}
                onChange={(e) => {
                  const next = [...rows]
                  next[index].quantity = Number(e.target.value)
                  setRows(next)
                }}
                className="w-24 rounded-xl border border-slate-200 px-2 py-2 text-sm"
                placeholder="Qty"
              />
              <input
                type="number"
                min={0}
                value={row.unitCost}
                onChange={(e) => {
                  const next = [...rows]
                  next[index].unitCost = Number(e.target.value)
                  setRows(next)
                }}
                className="w-28 rounded-xl border border-slate-200 px-2 py-2 text-sm"
                placeholder="Harga/satuan"
              />
              <input
                type="date"
                value={row.expirationDate}
                onChange={(e) => {
                  const next = [...rows]
                  next[index].expirationDate = e.target.value
                  setRows(next)
                }}
                className="rounded-xl border border-slate-200 px-2 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, i) => i !== index))}
                className="rounded-lg border border-red-200 p-2 text-red-500"
                aria-label="Hapus baris"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRows([...rows, { inventoryItemId: "", quantity: 1, unitCost: 0, expirationDate: "" }])}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"
          >
            <Plus size={14} /> Tambah baris
          </button>
          <div className="flex items-center gap-3">
            <span className="text-sm text-slate-500">
              Total: <strong className="text-slate-900">{rupiah(rows.reduce((s, r) => s + r.quantity * r.unitCost, 0))}</strong>
            </span>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Buat PO
            </button>
          </div>
        </div>
      </form>

      <section className="space-y-3">
        {loading && (
          <div className="flex items-center gap-2 rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
            <Loader2 size={16} className="animate-spin" /> Memuat PO…
          </div>
        )}
        {!loading && orders.length === 0 && (
          <div className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">Belum ada purchase order.</div>
        )}
        {orders.map((po) => (
          <article key={po._id} className="rounded-2xl bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-slate-900">{po.poNumber} {po.supplier && <span className="font-medium text-slate-500">· {po.supplier}</span>}</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  {new Date(po.createdAt).toLocaleDateString("id-ID", { dateStyle: "medium" })} · {po.items.length} item · {rupiah(po.totalAmount)}
                </p>
                <ul className="mt-2 space-y-0.5 text-xs text-slate-600">
                  {po.items.map((item: any, i: number) => (
                    <li key={i}>{item.quantity} {item.unit} × {item.name}</li>
                  ))}
                </ul>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_STYLE[po.status]}`}>{po.status}</span>
            </div>
            {(po.status === "ordered" || po.status === "draft") && (
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => receive(po._id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <PackageCheck size={12} /> Terima barang
                </button>
                <button
                  onClick={() => cancel(po._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600"
                >
                  <X size={12} /> Batalkan
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </div>
  )
}
