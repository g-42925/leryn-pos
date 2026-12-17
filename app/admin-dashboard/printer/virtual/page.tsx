"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  CircleDot,
  Loader2,
  Plug,
  PlugZap,
  Plus,
  RefreshCw,
  Trash2,
  MonitorSmartphone,
  Printer as PrinterIcon,
} from "lucide-react"
import useGlobalState from "@/store/global"
import { savePrinterAction } from "@/app/actions/printers"

const STATION_LABEL: Record<string, string> = {
  receipt: "Struk kasir",
  kitchen: "Dapur",
  bar: "Bar / Minuman",
}

const inputClass =
  "w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30"

interface VirtualPrinterView {
  id: string
  name: string
  host: string
  port: number
  station: "receipt" | "kitchen" | "bar"
  online: boolean
  jobCount: number
  connectedClients: number
}

interface JobView {
  id: string
  receivedAt: number
  sourceIp: string
  byteLength: number
  text: string
  decoded: { cut: boolean; initCount: number; unknownCommands: number; lines: any[] }
}

export default function VirtualPrinterPage() {
  const { accountId, branch: branchId, hasHydrated } = useGlobalState()
  const [printers, setPrinters] = useState<VirtualPrinterView[]>([])
  const [selectedId, setSelectedId] = useState<string>("")
  const [jobs, setJobs] = useState<JobView[]>([])
  const [name, setName] = useState("")
  const [station, setStation] = useState("kitchen")
  const [port, setPort] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const refresh = useCallback(async () => {
    try {
      const url = selectedId ? `/api/virtual-printer?printerId=${selectedId}` : "/api/virtual-printer"
      const res = await fetch(url, { cache: "no-store" })
      const data = await res.json()
      if (!data.success) return
      setPrinters(data.printers || [])
      if (selectedId) setJobs(data.jobs || [])
      else if (data.printers?.length) setSelectedId(data.printers[0].id)
    } catch {
      // polling dilewati sementara bila jaringan gagal
    }
  }, [selectedId])

  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 1500)
    return () => clearInterval(t)
  }, [refresh])

  const post = async (body: any) => {
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch("/api/virtual-printer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
      const data = await res.json()
      if (!data.success) setMessage({ ok: false, text: data.message || "Gagal." })
      await refresh()
      return data
    } finally {
      setBusy(false)
    }
  }

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    const data = await post({
      action: "create",
      name,
      station,
      port: port ? Number(port) : undefined,
    })
    if (data?.success) {
      setName("")
      setPort("")
      setSelectedId(data.printer.id)
    }
  }

  const applyForBranch = async (p: VirtualPrinterView) => {
    if (!accountId || !branchId) {
      setMessage({ ok: false, text: "Pilih cabang dulu sebelum mendaftarkan printer." })
      return
    }
    const res: any = await savePrinterAction(accountId, branchId, {
      name: p.name,
      host: p.host,
      port: p.port,
      station: p.station,
      enabled: true,
    })
    setMessage(
      res.success
        ? { ok: true, text: `Printer "${p.name}" terdaftar di cabang dan siap menerima cetak.` }
        : { ok: false, text: res.message }
    )
  }

  if (!hasHydrated) return null

  const selected = printers.find((p) => p.id === selectedId)

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
      <div className="mx-auto max-w-6xl space-y-8">
        <header>
          <Link
            href="/admin-dashboard/printer"
            className="inline-flex items-center gap-1 text-sm font-medium text-slate-500 hover:text-teal-600 transition-colors"
          >
            <ArrowLeft size={14} /> Kembali ke Printer Thermal
          </Link>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-500 to-cyan-500 text-white shadow-lg">
              <MonitorSmartphone size={24} />
            </span>
            Simulator Printer Virtual
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-500 dark:text-slate-400">
            Printer virtual mendengarkan perintah ESC/POS lewat TCP seperti printer jaringan sungguhan.
            Buat printer, daftarkan ke cabang, lalu kirim tes cetak atau transaksi untuk melihat struk yang dirender di sini.
          </p>
        </header>

        {message && (
          <p
            className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
              message.ok
                ? "border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300"
                : "border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400"
            }`}
          >
            {message.text}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
          <div className="space-y-4">
            <form
              onSubmit={create}
              className="space-y-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
            >
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Plus size={18} className="text-teal-600" /> Printer Virtual Baru
              </h2>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama (mis. Dapur Virtual)"
                className={inputClass}
              />
              <div className="flex gap-2">
                <select
                  value={station}
                  onChange={(e) => setStation(e.target.value)}
                  className={`${inputClass} flex-1`}
                >
                  {Object.entries(STATION_LABEL).map(([value, label]) => (
                    <option key={value} value={value} className="dark:bg-slate-900">
                      {label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={port}
                  onChange={(e) => setPort(e.target.value)}
                  placeholder="Port otomatis"
                  className={`${inputClass} w-36`}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white hover:bg-teal-700 disabled:opacity-50 transition-colors"
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Buat & Aktifkan
              </button>
            </form>

            <div className="space-y-3">
              {printers.length === 0 && (
                <p className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 text-sm text-slate-500 dark:text-slate-400">
                  Belum ada printer virtual. Buat satu di atas untuk mulai menerima perintah cetak.
                </p>
              )}
              {printers.map((p) => (
                <article
                  key={p.id}
                  onClick={() => setSelectedId(p.id)}
                  className={`cursor-pointer rounded-2xl border-2 bg-white dark:bg-slate-900 p-5 shadow-sm transition-colors ${
                    p.id === selectedId
                      ? "border-teal-500"
                      : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-teal-600">
                        <PrinterIcon size={18} />
                      </span>
                      <div>
                        <h3 className="font-extrabold">{p.name}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {p.host}:{p.port} · {STATION_LABEL[p.station]}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                        p.online
                          ? "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <CircleDot size={10} /> {p.online ? "online" : "offline"}
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {p.jobCount} job · {p.connectedClients} koneksi aktif
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.online ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          post({ action: "disconnect", id: p.id })
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors"
                      >
                        <Plug size={11} /> Putuskan
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          post({ action: "connect", id: p.id })
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-300 dark:border-teal-700 px-2.5 py-1.5 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-900/20 transition-colors"
                      >
                        <PlugZap size={11} /> Sambungkan
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        applyForBranch(p)
                      }}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors"
                    >
                      Daftarkan ke cabang
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        post({ action: "clearJobs", id: p.id })
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-teal-500 transition-colors"
                    >
                      <RefreshCw size={11} /> Kosongkan
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        post({ action: "remove", id: p.id })
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 dark:border-red-800 px-2.5 py-1.5 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">
                Job cetak {selected ? `· ${selected.name}` : ""}
              </h2>
              <button
                onClick={refresh}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-teal-500 transition-colors"
              >
                <RefreshCw size={12} /> Muat ulang
              </button>
            </div>
            {jobs.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada job. Daftarkan printer ini ke cabang, lalu kirim tes cetak dari halaman Printer Thermal untuk melihat struknya di sini.
              </div>
            )}
            {jobs.map((job) => (
              <article
                key={job.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {new Date(job.receivedAt).toLocaleString("id-ID")}
                  </span>
                  <span>
                    {job.byteLength} byte · dari {job.sourceIp} · init {job.decoded.initCount}× ·{" "}
                    {job.decoded.cut ? "potong kertas" : "tanpa potong"}
                    {job.decoded.unknownCommands > 0
                      ? ` · ${job.decoded.unknownCommands} perintah tak dikenal`
                      : ""}
                  </span>
                </div>
                <pre className="overflow-x-auto rounded-xl bg-slate-950 border border-slate-800 p-4 font-mono text-[11px] leading-snug text-slate-100">
                  {job.text}
                </pre>
              </article>
            ))}
          </div>
        </div>
      </div>
    </main>
  )
}
