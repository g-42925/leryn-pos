"use client"

import { useCallback, useEffect, useState } from "react"
import { Trash2, Loader2, Plus } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getBranchInventoryItemsAction } from "@/app/actions/manage-recipe"
import { listWasteLogsAction, createWasteLogAction } from "@/app/actions/inventory-admin"

const REASONS = [
  { value: "expired", label: "Kedaluwarsa" },
  { value: "spoiled", label: "Rusak / basi" },
  { value: "damaged", label: "Rusak fisik" },
  { value: "overproduction", label: "Produksi berlebih" },
  { value: "other", label: "Lainnya" },
]

const rupiah = (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)

export default function WastePage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === "superadmin"

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  const [items, setItems] = useState<any[]>([])
  const [logs, setLogs] = useState<any[]>([])
  const [form, setForm] = useState({ inventoryItemId: "", quantity: 1, reason: "expired", notes: "" })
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
    const [logRes, itemRes]: any[] = await Promise.all([
      listWasteLogsAction(accountId, branchId),
      getBranchInventoryItemsAction(branchId, accountId),
    ])
    if (logRes.success) setLogs(logRes.data)
    else setMessage({ ok: false, text: logRes.message })
    if (itemRes?.success) setItems(itemRes.data || [])
    setLoading(false)
  }, [accountId, branchId])

  useEffect(() => {
    load()
  }, [load])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage(null)
    if (!form.inventoryItemId) {
      setMessage({ ok: false, text: "Pilih bahan terlebih dahulu." })
      return
    }
    setSaving(true)
    const res: any = await createWasteLogAction(accountId, branchId, {
      inventoryItemId: form.inventoryItemId,
      quantity: Number(form.quantity),
      reason: form.reason as any,
      notes: form.notes,
    })
    setSaving(false)
    if (!res.success) {
      setMessage({ ok: false, text: res.message })
      return
    }
    setMessage({ ok: true, text: "Waste dicatat dan stok sudah dikurangi." })
    setForm({ inventoryItemId: "", quantity: 1, reason: "expired", notes: "" })
    load()
  }

  const selectedItem = items.find((i) => String(i._id) === form.inventoryItemId)
  const totalCost = logs.reduce((s, l) => s + (l.costAmount || 0), 0)

  if (!hasHydrated) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <Trash2 className="text-red-500" /> Waste Log
          </h1>
          <p className="text-sm text-slate-500 mt-1">Catat bahan terbuang; stok langsung berkurang dan biaya tercatat.</p>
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

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm h-fit">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><Plus size={16} /> Catat Waste</h2>
          <select
            value={form.inventoryItemId}
            onChange={(e) => setForm({ ...form, inventoryItemId: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          >
            <option value="">Pilih bahan…</option>
            {items.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name} · stok {item.usageQty} {item.usageUnit}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              min={0.0001}
              step="any"
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
              className="w-28 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            />
            <select
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>
          </div>
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            rows={2}
            placeholder="Catatan (opsional)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />} Simpan waste
          </button>
          <p className="text-[11px] text-slate-400">
            Satuan: {selectedItem?.usageUnit || "satuan pakai"}. Biaya dihitung dari harga pokok per satuan pakai.
          </p>
        </form>

        <section className="rounded-2xl bg-white shadow-sm overflow-hidden">
          <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-extrabold text-slate-900">Riwayat Waste</h2>
            <span className="text-xs font-bold text-red-500">Total {rupiah(totalCost)}</span>
          </header>
          {loading ? (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Memuat…</div>
          ) : logs.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Belum ada catatan waste.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {logs.map((log) => (
                <li key={log._id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{log.itemName}</p>
                    <p className="text-xs text-slate-500">
                      {log.quantity} {log.unit} · {REASONS.find((r) => r.value === log.reason)?.label || log.reason}
                      {log.notes ? ` · ${log.notes}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-red-500">{rupiah(log.costAmount || 0)}</p>
                    <p className="text-[11px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString("id-ID", { dateStyle: "short", timeStyle: "short" })}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
