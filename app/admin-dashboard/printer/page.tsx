"use client"

import { useCallback, useEffect, useState } from "react"
import { Printer as PrinterIcon, Loader2, Plus, Trash2, Send, Save } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import {
  listPrintersAction,
  savePrinterAction,
  deletePrinterAction,
  testPrinterAction,
} from "@/app/actions/printers"

const STATION_LABEL: Record<string, string> = {
  receipt: "Struk kasir",
  kitchen: "Dapur",
  bar: "Bar / Minuman",
}

const emptyForm = { _id: "", name: "", host: "", port: 9100, station: "kitchen", enabled: true }

export default function PrinterPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === "superadmin"

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  const [printers, setPrinters] = useState<any[]>([])
  const [form, setForm] = useState({ ...emptyForm })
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
    const res: any = await listPrintersAction(accountId, branchId)
    if (res.success) setPrinters(res.data)
    else setMessage({ ok: false, text: res.message })
    setLoading(false)
  }, [accountId, branchId])

  useEffect(() => {
    load()
  }, [load])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setMessage(null)
    const res: any = await savePrinterAction(accountId, branchId, {
      _id: form._id || undefined,
      name: form.name,
      host: form.host,
      port: Number(form.port),
      station: form.station,
      enabled: form.enabled,
    })
    setSaving(false)
    if (!res.success) {
      setMessage({ ok: false, text: res.message })
      return
    }
    setMessage({ ok: true, text: "Printer tersimpan." })
    setForm({ ...emptyForm })
    load()
  }

  const test = async (id: string) => {
    setMessage(null)
    const res: any = await testPrinterAction(accountId, branchId, id)
    setMessage(res.success ? { ok: true, text: "Tes cetak terkirim." } : { ok: false, text: res.message })
  }

  const remove = async (id: string) => {
    const res: any = await deletePrinterAction(accountId, branchId, id)
    if (!res.success) setMessage({ ok: false, text: res.message })
    load()
  }

  if (!hasHydrated) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <PrinterIcon className="text-teal-600" /> Printer Thermal
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Printer jaringan ESC/POS (port 9100). Tiket dapur & bar dirutekan otomatis per stasiun.
          </p>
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

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-5 shadow-sm h-fit">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Plus size={16} /> {form._id ? "Ubah Printer" : "Tambah Printer"}
          </h2>
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Nama printer (mis. Dapur Utama)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <input
            required
            value={form.host}
            onChange={(e) => setForm({ ...form, host: e.target.value })}
            placeholder="Alamat IP (mis. 192.168.1.50)"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
          <div className="flex gap-2">
            <input
              type="number"
              value={form.port}
              onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
              className="w-28 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            />
            <select
              value={form.station}
              onChange={(e) => setForm({ ...form, station: e.target.value })}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
            >
              {Object.entries(STATION_LABEL).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="h-4 w-4 rounded"
            />
            Aktif
          </label>
          <div className="flex gap-2">
            {form._id && (
              <button type="button" onClick={() => setForm({ ...emptyForm })} className="flex-1 rounded-xl border border-slate-200 py-2.5 text-sm font-bold text-slate-600">
                Batal
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {loading && (
            <div className="flex items-center gap-2 rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
              <Loader2 size={16} className="animate-spin" /> Memuat printer…
            </div>
          )}
          {!loading && printers.length === 0 && (
            <div className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-sm">
              Belum ada printer. Tambahkan printer jaringan yang mendukung ESC/POS.
            </div>
          )}
          {printers.map((p) => (
            <article key={p._id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm">
              <div>
                <h3 className="font-extrabold text-slate-900">{p.name}</h3>
                <p className="text-xs text-slate-500">
                  {p.host}:{p.port} · {STATION_LABEL[p.station]} · {p.enabled ? "aktif" : "nonaktif"}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => test(p._id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700">
                  <Send size={12} /> Tes
                </button>
                <button
                  onClick={() => setForm({ _id: p._id, name: p.name, host: p.host, port: p.port, station: p.station, enabled: p.enabled })}
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700"
                >
                  Ubah
                </button>
                <button onClick={() => remove(p._id)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600">
                  <Trash2 size={12} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}
