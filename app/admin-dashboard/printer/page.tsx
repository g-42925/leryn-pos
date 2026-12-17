"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  Printer as PrinterIcon,
  Loader2,
  Plus,
  Trash2,
  Send,
  Save,
  Radar,
  Link2,
  MonitorSmartphone,
  Wifi,
  CheckCircle2,
} from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import {
  listPrintersAction,
  savePrinterAction,
  deletePrinterAction,
  testPrinterAction,
  discoverPrintersAction,
} from "@/app/actions/printers"

const STATION_LABEL: Record<string, string> = {
  receipt: "Struk kasir",
  kitchen: "Dapur",
  bar: "Bar / Minuman",
}

const emptyForm = { _id: "", name: "", host: "", port: 9100, station: "kitchen", enabled: true }

const inputClass =
  "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-3 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30"

const secondaryButton =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors"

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
  const [discovering, setDiscovering] = useState(false)
  const [discovered, setDiscovered] = useState<
    { kind: "virtual" | "network"; name: string; host: string; port: number; station?: string }[]
  >([])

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
    const target = printers.find((p) => p._id === id)
    setMessage(null)
    const res: any = await testPrinterAction(accountId, branchId, id)
    if (res.success) {
      setMessage({
        ok: true,
        text:
          target?.host === "127.0.0.1" || target?.host === "localhost"
            ? `Tes cetak terkirim ke printer virtual ${target?.name}. Buka Simulator Virtual untuk melihat struk yang dirender.`
            : "Tes cetak terkirim ke printer.",
      })
    } else {
      setMessage({ ok: false, text: res.message })
    }
  }

  const remove = async (id: string) => {
    const res: any = await deletePrinterAction(accountId, branchId, id)
    if (!res.success) setMessage({ ok: false, text: res.message })
    load()
  }

  const discover = async () => {
    setDiscovering(true)
    setMessage(null)
    const res: any = await discoverPrintersAction(accountId, branchId)
    setDiscovering(false)
    if (res.success) {
      setDiscovered(res.data || [])
      if ((res.data || []).length === 0) {
        setMessage({ ok: false, text: "Tidak ada printer virtual atau asli yang ditemukan." })
      }
    } else {
      setMessage({ ok: false, text: res.message })
    }
  }

  const applyDiscovered = (p: { name: string; host: string; port: number; station?: string }) => {
    setForm({
      _id: "",
      name: p.name,
      host: p.host,
      port: p.port,
      station: p.station || "kitchen",
      enabled: true,
    })
  }

  if (!hasHydrated) return null

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="mb-2">
              <Link
                href="/admin-dashboard"
                className="text-sm font-medium text-slate-500 hover:text-teal-600 transition-colors"
              >
                ← Kembali ke Dashboard
              </Link>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-500 to-cyan-500 text-white shadow-lg">
                <PrinterIcon size={24} />
              </span>
              Printer Thermal
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Printer jaringan ESC/POS (port 9100). Tiket struk, dapur, dan bar dirutekan otomatis sesuai stasiun.
            </p>
          </div>
          {isSuperadmin && branches.length > 0 && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
            >
              {branches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </header>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={discover}
              disabled={discovering || !branchId}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50 transition-colors"
            >
              {discovering ? <Loader2 size={16} className="animate-spin" /> : <Radar size={16} />}
              Temukan Printer (Virtual & Asli)
            </button>
            <Link
              href="/admin-dashboard/printer/virtual"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors"
            >
              <Link2 size={16} /> Buka Simulator Virtual
            </Link>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              {
                n: "1",
                title: "Buat atau temukan",
                text: "Buat printer virtual di Simulator, atau tekan Temukan Printer untuk mencari printer virtual dan printer thermal asli di jaringan.",
              },
              {
                n: "2",
                title: "Daftarkan ke cabang",
                text: "Klik hasil pencarian untuk mengisi form lalu Simpan. Form yang sama dipakai untuk printer virtual maupun asli.",
              },
              {
                n: "3",
                title: "Uji cetak",
                text: "Tekan Tes. Printer virtual menampilkan struk hasil ESC/POS di Simulator; printer asli langsung mencetak kertas.",
              },
            ].map((step) => (
              <div
                key={step.n}
                className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4"
              >
                <div className="flex items-center gap-2 text-sm font-bold">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-xs text-white">
                    {step.n}
                  </span>
                  {step.title}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        {message && (
          <p
            className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
              message.ok
                ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300"
                : "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
            }`}
          >
            {message.ok && <CheckCircle2 size={18} className="mt-0.5 shrink-0" />}
            {message.text}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <form
            onSubmit={submit}
            className="h-fit space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
          >
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Plus size={18} className="text-teal-600" />
              {form._id ? "Ubah Printer" : "Tambah Printer"}
            </h2>

            {discovered.length > 0 && (
              <div className="space-y-2 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-900/20 p-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                  Hasil pencarian ({discovered.length})
                </h3>
                {discovered.map((d, i) => (
                  <button
                    key={`${d.host}:${d.port}:${i}`}
                    type="button"
                    onClick={() => applyDiscovered(d)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-left text-xs hover:border-teal-500 transition-colors"
                  >
                    <span className="flex items-center gap-1.5 font-bold">
                      {d.kind === "virtual" ? (
                        <MonitorSmartphone size={13} className="text-teal-600" />
                      ) : (
                        <Wifi size={13} className="text-sky-600" />
                      )}
                      {d.name}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {d.kind === "virtual" ? "virtual" : "asli"} · {d.host}:{d.port}
                    </span>
                  </button>
                ))}
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Klik salah satu untuk mengisi form, lalu tekan Simpan.
                </p>
              </div>
            )}

            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Nama printer (mis. Dapur Utama)"
              className={inputClass}
            />
            <input
              required
              value={form.host}
              onChange={(e) => setForm({ ...form, host: e.target.value })}
              placeholder="Alamat IP (mis. 192.168.1.50 atau 127.0.0.1)"
              className={inputClass}
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={form.port}
                onChange={(e) => setForm({ ...form, port: Number(e.target.value) })}
                className={`${inputClass} w-28`}
              />
              <select
                value={form.station}
                onChange={(e) => setForm({ ...form, station: e.target.value })}
                className={`${inputClass} flex-1`}
              >
                {Object.entries(STATION_LABEL).map(([value, label]) => (
                  <option key={value} value={value} className="dark:bg-slate-900">
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                className="h-4 w-4 rounded accent-teal-600"
              />
              Aktif
            </label>
            <div className="flex gap-2">
              {form._id && (
                <button
                  type="button"
                  onClick={() => setForm({ ...emptyForm })}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-3 text-sm font-bold text-slate-600 dark:text-slate-300 hover:border-slate-400 transition-colors"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50 transition-colors"
              >
                {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Simpan
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {loading && (
              <div className="flex items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-500 shadow-sm">
                <Loader2 size={16} className="animate-spin" /> Memuat printer…
              </div>
            )}
            {!loading && printers.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada printer terdaftar. Buat printer virtual di Simulator atau cari printer thermal asli lewat tombol Temukan Printer.
              </div>
            )}
            {printers.map((p) => (
              <article
                key={p._id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-teal-600">
                    <PrinterIcon size={18} />
                  </span>
                  <div>
                    <h3 className="font-extrabold">{p.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.host}:{p.port} · {STATION_LABEL[p.station]} ·{" "}
                      <span className={p.enabled ? "text-emerald-600 dark:text-emerald-400 font-semibold" : "text-slate-400"}>
                        {p.enabled ? "aktif" : "nonaktif"}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => test(p._id)} className={secondaryButton}>
                    <Send size={12} /> Tes
                  </button>
                  <button
                    onClick={() =>
                      setForm({
                        _id: p._id,
                        name: p.name,
                        host: p.host,
                        port: p.port,
                        station: p.station,
                        enabled: p.enabled,
                      })
                    }
                    className={secondaryButton}
                  >
                    Ubah
                  </button>
                  <button
                    onClick={() => remove(p._id)}
                    className="inline-flex items-center justify-center rounded-xl border border-red-200 dark:border-red-800 px-3 py-1.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
