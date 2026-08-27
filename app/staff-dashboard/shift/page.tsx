"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import {
  Wallet, Plus, ArrowDownLeft, ArrowUpRight, Loader2, RefreshCw,
  CheckCircle, AlertTriangle, History, ChevronDown, ChevronRight, Clock,
  Lock, Unlock, Calculator, TrendingUp, CreditCard, Banknote, QrCode,
  ReceiptText, X, ChevronUp, Printer, Package
} from "lucide-react"
import {
  getActiveShiftAction, openShiftAction,
  addCashDrawerTransactionAction, closeShiftAction,
  getShiftHistoryAction, getShiftSummaryAction,
  getFullShiftHistoryAction
} from "@/app/actions/manage-shift"

// ─── Helpers ─────────────────────────────────────────────────────────────────
const fmt = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n)

const fmtTime = (d: string | Date) =>
  new Date(d).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })

const fmtDuration = (start: string | Date, end?: string | Date) => {
  const s = new Date(start).getTime()
  const e = end ? new Date(end).getTime() : Date.now()
  const diff = Math.floor((e - s) / 1000)
  const h = Math.floor(diff / 3600)
  const m = Math.floor((diff % 3600) / 60)
  return `${h}j ${m}m`
}

const METHOD_LABEL: Record<string, string> = {
  cash: "Tunai", qris: "QRIS", credit_card: "Kartu Kredit",
  debit_card: "Kartu Debit", e_wallet: "E-Wallet", other: "Lainnya"
}

const METHOD_COLOR: Record<string, string> = {
  cash: "bg-emerald-100 text-emerald-700 border-emerald-200",
  qris: "bg-violet-100 text-violet-700 border-violet-200",
  credit_card: "bg-blue-100 text-blue-700 border-blue-200",
  debit_card: "bg-sky-100 text-sky-700 border-sky-200",
  e_wallet: "bg-orange-100 text-orange-700 border-orange-200",
  other: "bg-slate-100 text-slate-700 border-slate-200",
}

// ─── Denominasi Rupiah ────────────────────────────────────────────────────────
const DENOMINATIONS = [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100]

// ─── Sub Components ───────────────────────────────────────────────────────────
function StatCard({ label, value, sub, color, icon: Icon }: {
  label: string; value: string; sub?: string; color: string; icon: any
}) {
  return (
    <div className={`relative overflow-hidden rounded-2xl p-5 border ${color}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider opacity-60 mb-1">{label}</p>
          <p className="text-2xl font-black leading-tight">{value}</p>
          {sub && <p className="text-xs opacity-60 mt-1">{sub}</p>}
        </div>
        <div className="opacity-15 shrink-0">
          <Icon size={44} />
        </div>
      </div>
    </div>
  )
}

// ─── Cash Count Modal (Hitung Uang per Denominasi) ────────────────────────────
function CashCountModal({ onConfirm, onClose, expectedCash }: {
  onConfirm: (total: number) => void
  onClose: () => void
  expectedCash: number
}) {
  const [counts, setCounts] = useState<Record<number, number>>({})
  const total = DENOMINATIONS.reduce((acc, d) => acc + (counts[d] || 0) * d, 0)
  const diff = total - expectedCash

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-800 to-slate-700 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Calculator size={22} />
            <div>
              <h2 className="font-extrabold text-lg">Hitung Uang Fisik</h2>
              <p className="text-slate-300 text-xs">Masukkan jumlah lembar/koin per denominasi</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center">
            <X size={16} />
          </button>
        </div>

        <div className="p-5 max-h-[60vh] overflow-y-auto space-y-2">
          {DENOMINATIONS.map(denom => (
            <div key={denom} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
              <span className="text-sm font-bold text-slate-700 w-28 shrink-0">{fmt(denom)}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCounts(p => ({ ...p, [denom]: Math.max(0, (p[denom] || 0) - 1) }))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:border-rose-300 hover:text-rose-500 flex items-center justify-center transition-colors"
                ><ArrowUpRight size={14} className="rotate-180" /></button>
                <input
                  type="number" min={0}
                  value={counts[denom] || ""}
                  placeholder="0"
                  onChange={e => setCounts(p => ({ ...p, [denom]: Number(e.target.value) || 0 }))}
                  className="w-16 text-center font-bold text-sm border border-slate-200 rounded-lg py-1.5 outline-none focus:border-teal-400"
                />
                <button
                  onClick={() => setCounts(p => ({ ...p, [denom]: (p[denom] || 0) + 1 }))}
                  className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-500 hover:border-emerald-300 hover:text-emerald-500 flex items-center justify-center transition-colors"
                ><Plus size={14} /></button>
              </div>
              <span className="text-sm font-semibold text-slate-500 w-28 text-right shrink-0">
                = {fmt((counts[denom] || 0) * denom)}
              </span>
            </div>
          ))}
        </div>

        {/* Summary footer */}
        <div className="border-t bg-white p-5 space-y-3">
          <div className="flex justify-between items-center">
            <span className="font-semibold text-slate-600">Total Hitungan</span>
            <span className="text-2xl font-black text-slate-800">{fmt(total)}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-slate-500">Ekspektasi Sistem</span>
            <span className="font-bold text-slate-500">{fmt(expectedCash)}</span>
          </div>
          <div className={`flex justify-between items-center p-3 rounded-xl font-bold ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : diff > 0 ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-red-700'}`}>
            <span>Selisih</span>
            <span className="text-lg">{diff >= 0 ? '+' : ''}{fmt(diff)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button onClick={onClose} className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-all">Batal</button>
            <button
              onClick={() => onConfirm(total)}
              className="py-3 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white rounded-xl font-bold transition-all shadow-lg shadow-rose-500/25"
            >Gunakan Nilai Ini</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── End of Day Report (printable) ────────────────────────────────────────────
function EndOfDayReport({ summary, shiftData, onClose }: {
  summary: any; shiftData: any; onClose: () => void
}) {
  const printRef = useRef<HTMLDivElement>(null)

  const handlePrint = () => {
    const content = printRef.current?.innerHTML
    const w = window.open("", "_blank")
    if (!w || !content) return
    w.document.write(`
      <html><head><title>Laporan End of Day</title>
      <style>
        * { margin:0; padding:0; box-sizing:border-box; }
        body { font-family: 'Courier New', monospace; font-size: 12px; color: #000; padding: 16px; max-width: 340px; margin:auto; }
        .divider { border-top: 1px dashed #000; margin: 8px 0; }
        .row { display: flex; justify-content: space-between; margin: 3px 0; }
        .bold { font-weight: bold; }
        .center { text-align: center; }
        .title { font-size: 16px; font-weight: bold; text-align:center; margin-bottom:4px; }
        .sub { font-size: 10px; color:#555; text-align:center; margin-bottom:8px; }
        .highlight { background:#f0f0f0; padding:4px 6px; border-radius:4px; margin:4px 0; }
        .positive { color: green; }
        .negative { color: red; }
      </style></head><body>${content}</body></html>
    `)
    w.document.close()
    setTimeout(() => { w.print(); w.close() }, 300)
  }

  const shift = summary?.shift || shiftData
  const totalCashIn = (shift?.cashDrawerTransactions || [])
    .filter((t: any) => t.type === "in").reduce((a: number, t: any) => a + t.amount, 0)
  const totalCashOut = (shift?.cashDrawerTransactions || [])
    .filter((t: any) => t.type === "out").reduce((a: number, t: any) => a + t.amount, 0)
  const totalNonCash = (shift?.nonCashTransactions || []).reduce((a: number, t: any) => a + t.amount, 0)
  const payBreakdown: Record<string, number> = summary?.paymentBreakdown || {}
  const diff = shift?.difference ?? (shift?.actualCash - shift?.expectedCash)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-500 to-teal-600 p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <ReceiptText size={22} />
            <h2 className="font-extrabold text-lg">Laporan End of Day</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white text-sm font-bold rounded-xl transition-all"
            >
              <Printer size={14} /> Print
            </button>
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6">
          {/* Printable Content */}
          <div ref={printRef}>
            <div className="title">LAPORAN END OF DAY</div>
            <div className="sub">Rekonsiliasi Kas Shift</div>
            <div className="divider" />

            <div className="space-y-1 text-sm text-slate-600">
              <div className="flex justify-between">
                <span>Dibuka</span>
                <span className="font-semibold">{fmtTime(shift?.openedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Ditutup</span>
                <span className="font-semibold">{fmtTime(shift?.closedAt || new Date())}</span>
              </div>
              <div className="flex justify-between">
                <span>Durasi</span>
                <span className="font-semibold">{fmtDuration(shift?.openedAt, shift?.closedAt)}</span>
              </div>
              {summary?.orderCount !== undefined && (
                <div className="flex justify-between">
                  <span>Total Order Selesai</span>
                  <span className="font-semibold">{summary.orderCount} order</span>
                </div>
              )}
            </div>

            <div className="my-4 border-t border-dashed border-slate-200" />

            {/* Kas Tunai */}
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Rekonsiliasi Kas Tunai</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Saldo Awal</span>
                <span className="font-bold">{fmt(shift?.startingCash || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-600">+ Kas Masuk Tunai</span>
                <span className="font-bold text-emerald-600">+{fmt(totalCashIn)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-red-500">- Kas Keluar</span>
                <span className="font-bold text-red-500">-{fmt(totalCashOut)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100">
                <span className="font-bold text-slate-700">Ekspektasi di Laci</span>
                <span className="font-black text-teal-700">{fmt(shift?.expectedCash || 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-slate-700">Aktual (Hitungan Fisik)</span>
                <span className="font-black">{fmt(shift?.actualCash || 0)}</span>
              </div>
              <div className={`flex justify-between p-3 rounded-xl font-bold text-base ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : diff > 0 ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-red-700'}`}>
                <span>Selisih Kas</span>
                <span>{diff >= 0 ? '+' : ''}{fmt(diff)}</span>
              </div>
            </div>

            <div className="my-4 border-t border-dashed border-slate-200" />

            {/* Non-Cash */}
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Penerimaan Non-Tunai</p>
            <div className="space-y-2 text-sm">
              {Object.entries(payBreakdown).filter(([m]) => m !== 'cash').map(([method, amount]) => (
                <div key={method} className="flex justify-between">
                  <span className="text-slate-500">{METHOD_LABEL[method] || method}</span>
                  <span className="font-bold text-violet-700">+{fmt(amount)}</span>
                </div>
              ))}
              {totalNonCash === 0 && (
                <div className="text-slate-400 text-xs text-center py-2">Tidak ada penerimaan non-tunai</div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-100">
                <span className="font-bold text-slate-700">Total Non-Tunai</span>
                <span className="font-black text-violet-700">{fmt(totalNonCash)}</span>
              </div>
            </div>

            <div className="my-4 border-t border-dashed border-slate-200" />

            {/* Grand Summary */}
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Ringkasan Total</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Penerimaan Tunai (bersih)</span>
                <span className="font-bold text-emerald-600">{fmt(totalCashIn)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Penerimaan Non-Tunai</span>
                <span className="font-bold text-violet-600">{fmt(totalNonCash)}</span>
              </div>
              <div className="flex justify-between p-3 rounded-xl bg-slate-800 text-white font-black text-base mt-1">
                <span>Total Penjualan Shift</span>
                <span>{fmt(totalCashIn + totalNonCash)}</span>
              </div>
            </div>
          </div>

          {/* Non-printable note on diff */}
          {diff !== 0 && (
            <div className={`mt-4 p-4 rounded-2xl flex items-start gap-3 ${diff < 0 ? 'bg-red-50 text-red-700 border border-red-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <p className="text-sm font-medium">
                {diff < 0
                  ? `⚠️ Ada kekurangan ${fmt(Math.abs(diff))} di laci. Mohon periksa struk kasir dan otorisasi manajer.`
                  : `ℹ️ Ada kelebihan ${fmt(diff)} di laci. Pastikan tidak ada double entry.`}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ShiftPage() {
  const [shift, setShift] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [history, setHistory] = useState<any[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [shiftSummary, setShiftSummary] = useState<any>(null)
  const [showReport, setShowReport] = useState(false)
  const [loadingReport, setLoadingReport] = useState(false)

  // Open shift
  const [startingCash, setStartingCash] = useState<number | "">("")
  const [openingShift, setOpeningShift] = useState(false)

  // Cash drawer transaction
  const [txType, setTxType] = useState<"in" | "out">("in")
  const [txAmount, setTxAmount] = useState<number | "">("")
  const [txReason, setTxReason] = useState("")
  const [submittingTx, setSubmittingTx] = useState(false)
  const [txMsg, setTxMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)

  // Close shift flow
  const [closeStep, setCloseStep] = useState<"idle" | "count" | "confirm" | "result">("idle")
  const [actualCash, setActualCash] = useState<number | "">("")
  const [closingShift, setClosingShift] = useState(false)
  const [closeResult, setCloseResult] = useState<any>(null)
  const [showCashCount, setShowCashCount] = useState(false)

  // Derive stats from active shift
  const totalCashIn = (shift?.cashDrawerTransactions || [])
    .filter((t: any) => t.type === "in").reduce((acc: number, t: any) => acc + t.amount, 0)
  const totalCashOut = (shift?.cashDrawerTransactions || [])
    .filter((t: any) => t.type === "out").reduce((acc: number, t: any) => acc + t.amount, 0)
  const totalNonCash = (shift?.nonCashTransactions || []).reduce((acc: number, t: any) => acc + t.amount, 0)

  // ─── Load Data ───────────────────────────────────────────────────────────
  const reload = useCallback(async () => {
    setLoading(true)
    const res = await getActiveShiftAction()
    if (res.success) setShift(res.data)
    setLoading(false)
  }, [])

  const loadHistory = async () => {
    const res = await getFullShiftHistoryAction(10)
    if (res.success) setHistory(res.data || [])
    setShowHistory(true)
  }

  useEffect(() => { reload() }, [reload])

  // ─── Handlers ────────────────────────────────────────────────────────────
  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault()
    setOpeningShift(true)
    const res = await openShiftAction(Number(startingCash) || 0)
    if (res.success) { setShift(res.data); setStartingCash("") }
    setOpeningShift(false)
  }

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!txAmount || !txReason.trim()) return
    setSubmittingTx(true)
    const res = await addCashDrawerTransactionAction(shift._id, txType, Number(txAmount), txReason)
    if (res.success) {
      setTxAmount(""); setTxReason("")
      setTxMsg({ type: "success", text: `Kas ${txType === "in" ? "masuk" : "keluar"} berhasil dicatat!` })
      await reload()
    } else {
      setTxMsg({ type: "error", text: res.message || "Terjadi kesalahan." })
    }
    setSubmittingTx(false)
    setTimeout(() => setTxMsg(null), 3000)
  }

  const handleCloseShift = async () => {
    if (actualCash === "") return
    setClosingShift(true)
    const res = await closeShiftAction(shift._id, Number(actualCash))
    if (res.success) {
      setCloseResult(res.data)
      // Load summary
      setLoadingReport(true)
      const summaryRes = await getShiftSummaryAction(res.data._id)
      if (summaryRes.success) setShiftSummary(summaryRes.data)
      setLoadingReport(false)
      setShift(null)
      setCloseStep("result")
    }
    setClosingShift(false)
  }

  const handleViewReport = async (shiftId: string) => {
    setLoadingReport(true)
    const res = await getShiftSummaryAction(shiftId)
    if (res.success) { setShiftSummary(res.data); setShowReport(true) }
    setLoadingReport(false)
  }

  // ─── Loading ─────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-teal-500/10 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
          </div>
          <p className="text-slate-500 font-medium">Memeriksa shift aktif...</p>
        </div>
      </div>
    )
  }

  // ─── Result: Shift berhasil ditutup ───────────────────────────────────────
  if (closeStep === "result" && closeResult) {
    const diff = closeResult.difference
    const cashIn = (closeResult.cashDrawerTransactions || [])
      .filter((t: any) => t.type === "in").reduce((acc: number, t: any) => acc + t.amount, 0)
    const nonCash = (closeResult.nonCashTransactions || []).reduce((acc: number, t: any) => acc + t.amount, 0)

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-emerald-50/20 p-6 sm:p-10">
        {showReport && shiftSummary && (
          <EndOfDayReport summary={shiftSummary} shiftData={closeResult} onClose={() => setShowReport(false)} />
        )}

        <div className="max-w-lg mx-auto">
          {/* Success header */}
          <div className="text-center mb-8">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center mx-auto mb-5 shadow-2xl shadow-teal-500/30">
              <CheckCircle size={40} className="text-white" />
            </div>
            <h1 className="text-3xl font-extrabold mb-2">Shift Ditutup!</h1>
            <p className="text-slate-500">
              {fmtTime(closeResult.openedAt)} → {fmtTime(closeResult.closedAt)} · {fmtDuration(closeResult.openedAt, closeResult.closedAt)}
            </p>
          </div>

          {/* Summary cards */}
          <div className="grid grid-cols-2 gap-3 mb-5">
            <div className="bg-white rounded-2xl border border-slate-100 p-4 text-center shadow-sm">
              <p className="text-xs text-slate-400 font-medium">Total Tunai</p>
              <p className="text-xl font-black text-emerald-600 mt-1">{fmt(cashIn)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-100 p-4 text-center shadow-sm">
              <p className="text-xs text-slate-400 font-medium">Total Non-Tunai</p>
              <p className="text-xl font-black text-violet-600 mt-1">{fmt(nonCash)}</p>
            </div>
          </div>

          {/* Reconciliation */}
          <div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-6 space-y-3 mb-4">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">Rekonsiliasi Kas</p>
            {[
              { label: "Saldo Awal", value: fmt(closeResult.startingCash), cls: "text-slate-700" },
              { label: "+ Kas Masuk Tunai", value: `+${fmt(cashIn)}`, cls: "text-emerald-600" },
              { label: "- Kas Keluar", value: `-${fmt((closeResult.cashDrawerTransactions || []).filter((t: any) => t.type === "out").reduce((a: number, t: any) => a + t.amount, 0))}`, cls: "text-red-500" },
              { label: "Ekspektasi di Laci", value: fmt(closeResult.expectedCash), cls: "text-teal-700 font-black" },
              { label: "Aktual (Hitungan Fisik)", value: fmt(closeResult.actualCash), cls: "text-slate-700" },
            ].map(r => (
              <div key={r.label} className="flex justify-between py-2 border-b border-slate-50 last:border-0">
                <span className="text-slate-500 text-sm">{r.label}</span>
                <span className={`font-bold text-sm ${r.cls}`}>{r.value}</span>
              </div>
            ))}
            <div className={`flex justify-between py-3 px-4 rounded-2xl mt-2 ${diff === 0 ? 'bg-emerald-50' : diff > 0 ? 'bg-blue-50' : 'bg-red-50'}`}>
              <span className={`font-bold ${diff === 0 ? 'text-emerald-700' : diff > 0 ? 'text-blue-700' : 'text-red-700'}`}>Selisih Kas</span>
              <span className={`text-xl font-black ${diff === 0 ? 'text-emerald-600' : diff > 0 ? 'text-blue-600' : 'text-red-600'}`}>
                {diff > 0 ? '+' : ''}{fmt(diff)}
              </span>
            </div>
          </div>

          {diff !== 0 && (
            <div className={`mb-4 p-4 rounded-2xl flex items-start gap-3 ${diff < 0 ? 'bg-red-50 text-red-700 border border-red-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <p className="text-sm font-medium">
                {diff < 0
                  ? `Terdapat kekurangan ${fmt(Math.abs(diff))}. Mohon periksa kembali struk & catatan kasir.`
                  : `Terdapat kelebihan ${fmt(diff)} di laci kasir.`}
              </p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setShowReport(true)}
              disabled={loadingReport}
              className="py-3.5 bg-white border-2 border-slate-200 hover:border-teal-400 text-slate-700 hover:text-teal-700 rounded-2xl font-bold transition-all flex items-center justify-center gap-2"
            >
              {loadingReport ? <Loader2 size={16} className="animate-spin" /> : <ReceiptText size={16} />}
              Laporan Detail
            </button>
            <button
              onClick={() => { setCloseStep("idle"); setCloseResult(null); reload() }}
              className="py-3.5 bg-gradient-to-r from-teal-500 to-emerald-500 text-white rounded-2xl font-bold transition-all shadow-lg shadow-teal-500/25 hover:from-teal-600 hover:to-emerald-600"
            >
              Buka Shift Baru
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ─── No Active Shift: Open Shift ──────────────────────────────────────────
  if (!shift) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-teal-50/30 p-6 sm:p-10">
        {showReport && shiftSummary && (
          <EndOfDayReport summary={shiftSummary} shiftData={shiftSummary?.shift} onClose={() => setShowReport(false)} />
        )}

        <div className="max-w-md mx-auto">
          {/* Header */}
          <div className="text-center mb-10">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center mx-auto mb-5 shadow-2xl shadow-teal-500/30">
              <Wallet size={40} className="text-white" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight mb-2">Buka Shift Kasir</h1>
            <p className="text-slate-500">Hitung dan masukkan saldo awal di laci kasir untuk memulai.</p>
          </div>

          {/* Open Shift Form */}
          <form onSubmit={handleOpenShift} className="bg-white rounded-3xl shadow-2xl shadow-slate-200/50 border border-slate-100 p-8 space-y-5">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">Saldo Awal Laci (Rp)</label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400">Rp</span>
                <input
                  type="number" placeholder="100000"
                  value={startingCash}
                  onChange={e => setStartingCash(e.target.value ? Number(e.target.value) : "")}
                  className="w-full pl-12 pr-4 py-4 text-xl font-bold rounded-2xl border-2 border-slate-200 focus:border-teal-400 focus:ring-4 focus:ring-teal-400/20 outline-none transition-all"
                  required
                />
              </div>
              <p className="text-xs text-slate-400 mt-2">Jumlah uang fisik yang tersedia di laci sebelum transaksi dimulai.</p>
            </div>

            <div className="bg-teal-50 rounded-2xl p-4 border border-teal-100">
              <p className="text-sm font-semibold text-teal-700">
                💡 <strong>Tips:</strong> Saldo awal biasanya berisi pecahan kecil untuk kembalian (Rp 50.000 – Rp 200.000).
              </p>
            </div>

            <button
              type="submit"
              disabled={openingShift || startingCash === ""}
              className="w-full py-4 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 disabled:opacity-50 text-white rounded-2xl font-bold text-lg transition-all flex items-center justify-center gap-2 shadow-lg shadow-teal-500/30"
            >
              {openingShift ? <Loader2 className="animate-spin" size={20} /> : <Unlock size={20} />}
              Mulai Shift
            </button>
          </form>

          {/* History */}
          <div className="mt-8">
            <button
              onClick={showHistory ? () => setShowHistory(false) : loadHistory}
              className="w-full flex items-center justify-center gap-2 py-3 text-slate-500 hover:text-slate-700 font-medium transition-colors"
            >
              <History size={16} />
              {showHistory ? "Sembunyikan" : "Lihat"} Riwayat Shift
              {showHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showHistory && (
              <div className="mt-4 space-y-3">
                {history.length === 0
                  ? <p className="text-center text-sm text-slate-400">Belum ada riwayat shift.</p>
                  : history.map((s: any) => {
                    const cashInH = (s.cashDrawerTransactions || []).filter((t: any) => t.type === "in").reduce((a: number, t: any) => a + t.amount, 0)
                    const nonCashH = (s.nonCashTransactions || []).reduce((a: number, t: any) => a + t.amount, 0)
                    return (
                      <div key={s._id} className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm">
                        <div className="flex justify-between items-start mb-3">
                          <div className="flex items-center gap-2">
                            <Clock size={14} className="text-slate-400" />
                            <span className="text-xs font-medium text-slate-500">{fmtTime(s.closedAt)}</span>
                            <span className="text-xs text-slate-300">·</span>
                            <span className="text-xs text-slate-400">{fmtDuration(s.openedAt, s.closedAt)}</span>
                          </div>
                          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${s.difference < 0 ? 'bg-red-100 text-red-600' : s.difference > 0 ? 'bg-blue-100 text-blue-600' : 'bg-emerald-100 text-emerald-600'}`}>
                            Selisih: {s.difference >= 0 ? '+' : ''}{fmt(s.difference)}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-center text-sm mb-3">
                          <div><p className="text-xs text-slate-400">Awal</p><p className="font-bold">{fmt(s.startingCash)}</p></div>
                          <div><p className="text-xs text-emerald-500">Tunai</p><p className="font-bold text-emerald-600">{fmt(cashInH)}</p></div>
                          <div><p className="text-xs text-violet-500">Non-Tunai</p><p className="font-bold text-violet-600">{fmt(nonCashH)}</p></div>
                          <div><p className="text-xs text-slate-400">Aktual</p><p className="font-bold">{fmt(s.actualCash)}</p></div>
                        </div>
                        <button
                          onClick={() => handleViewReport(s._id)}
                          disabled={loadingReport}
                          className="w-full py-2 text-xs font-bold text-teal-600 bg-teal-50 hover:bg-teal-100 rounded-xl transition-colors flex items-center justify-center gap-1"
                        >
                          {loadingReport ? <Loader2 size={12} className="animate-spin" /> : <ReceiptText size={12} />}
                          Lihat Laporan Detail
                        </button>
                      </div>
                    )
                  })}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ─── Active Shift View ─────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-teal-50/30 p-4 sm:p-8">
      {showCashCount && (
        <CashCountModal
          expectedCash={shift.expectedCash}
          onConfirm={(total) => { setActualCash(total); setShowCashCount(false); setCloseStep("confirm") }}
          onClose={() => setShowCashCount(false)}
        />
      )}
      {showReport && shiftSummary && (
        <EndOfDayReport summary={shiftSummary} shiftData={shift} onClose={() => setShowReport(false)} />
      )}

      <div className="max-w-5xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Shift Aktif</span>
              <span className="text-xs text-slate-400 ml-1">{fmtDuration(shift.openedAt)}</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">Laci Kasir</h1>
            <p className="text-slate-500 text-sm mt-0.5">Dibuka: {fmtTime(shift.openedAt)}</p>
          </div>
          <button onClick={reload} className="p-2.5 rounded-xl text-slate-500 hover:text-slate-900 bg-white border border-slate-200 shadow-sm transition-all hover:shadow-md">
            <RefreshCw size={16} />
          </button>
        </div>

        {/* Stat Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <StatCard label="Saldo Awal" value={fmt(shift.startingCash)} color="bg-slate-50 border-slate-200 text-slate-700" icon={Wallet} />
          <StatCard label="Ekspektasi Laci" value={fmt(shift.expectedCash)} color="bg-teal-50 border-teal-200 text-teal-700" icon={Banknote} sub={`+${fmt(totalCashIn - totalCashOut)} dari awal`} />
          <StatCard label="Non-Tunai Masuk" value={fmt(totalNonCash)} color="bg-violet-50 border-violet-200 text-violet-700" icon={QrCode} />
          <StatCard label="Total Penjualan" value={fmt(totalCashIn + totalNonCash)} color="bg-emerald-50 border-emerald-200 text-emerald-700" icon={TrendingUp} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* Left: Transactions */}
          <div className="lg:col-span-3 space-y-5">
            {/* Add Transaction */}
            <div className="bg-white rounded-3xl shadow-lg shadow-slate-100 border border-slate-100 p-6">
              <h2 className="font-bold text-lg mb-5 flex items-center gap-2">
                <Plus size={18} className="text-teal-500" /> Catat Arus Kas
              </h2>

              {txMsg && (
                <div className={`mb-4 p-3 rounded-xl text-sm font-medium border ${txMsg.type === "success" ? "bg-emerald-50 text-emerald-700 border-emerald-200" : "bg-red-50 text-red-700 border-red-200"}`}>
                  {txMsg.text}
                </div>
              )}

              <form onSubmit={handleAddTx} className="space-y-4">
                <div className="flex gap-2 p-1 bg-slate-100 rounded-2xl">
                  <button type="button" onClick={() => setTxType("in")}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${txType === "in" ? "bg-white text-emerald-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  ><ArrowDownLeft size={16} /> Kas Masuk</button>
                  <button type="button" onClick={() => setTxType("out")}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all ${txType === "out" ? "bg-white text-red-600 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
                  ><ArrowUpRight size={16} /> Kas Keluar</button>
                </div>

                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">Rp</span>
                  <input type="number" placeholder="Nominal" value={txAmount}
                    onChange={e => setTxAmount(e.target.value ? Number(e.target.value) : "")}
                    className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-400 focus:border-teal-400 outline-none transition-all font-bold" required
                  />
                </div>

                <input type="text" placeholder="Keterangan (Contoh: Bayar galon, Uang parkir...)"
                  value={txReason} onChange={e => setTxReason(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-400 focus:border-teal-400 outline-none transition-all text-sm" required
                />

                <button type="submit" disabled={submittingTx}
                  className={`w-full py-3 rounded-xl font-bold text-white transition-all flex items-center justify-center gap-2 ${txType === "in" ? "bg-emerald-500 hover:bg-emerald-600 shadow-lg shadow-emerald-500/20" : "bg-red-500 hover:bg-red-600 shadow-lg shadow-red-500/20"}`}
                >
                  {submittingTx ? <Loader2 className="animate-spin w-4 h-4" /> : txType === "in" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                  Catat {txType === "in" ? "Kas Masuk" : "Kas Keluar"}
                </button>
              </form>
            </div>

            {/* Transaction History */}
            <div className="bg-white rounded-3xl shadow-lg shadow-slate-100 border border-slate-100 p-6">
              <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
                <History size={18} className="text-slate-400" /> Riwayat Transaksi Shift Ini
              </h2>
              {(() => {
                const allTx = [
                  ...(shift.cashDrawerTransactions || []).map((t: any) => ({ ...t, isCash: true })),
                  ...(shift.nonCashTransactions || []).map((t: any) => ({ ...t, isCash: false })),
                ].sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())

                if (allTx.length === 0) return (
                  <div className="text-center py-10 text-slate-400">
                    <Wallet size={32} className="mx-auto mb-2 opacity-30" />
                    <p className="text-sm">Belum ada transaksi.</p>
                  </div>
                )

                return (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {allTx.map((tx: any, i: number) => tx.isCash ? (
                      <div key={i} className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 border border-slate-100">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${tx.type === "in" ? "bg-emerald-100 text-emerald-600" : "bg-red-100 text-red-600"}`}>
                            {tx.type === "in" ? <ArrowDownLeft size={16} /> : <ArrowUpRight size={16} />}
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-slate-700">{tx.reason}</p>
                            <p className="text-xs text-slate-400">{fmtTime(tx.time)}</p>
                          </div>
                        </div>
                        <span className={`font-bold text-sm ${tx.type === "in" ? "text-emerald-600" : "text-red-600"}`}>
                          {tx.type === "in" ? "+" : "-"}{fmt(tx.amount)}
                        </span>
                      </div>
                    ) : (
                      <div key={i} className="flex items-center justify-between p-3 rounded-2xl bg-violet-50 border border-violet-100">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-violet-100 text-violet-600">
                            <CreditCard size={16} />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-violet-900">
                              {METHOD_LABEL[tx.method] || tx.method?.toUpperCase()} {tx.orderId ? `· Order #${tx.orderId.slice(-6).toUpperCase()}` : ""}
                            </p>
                            <p className="text-xs text-violet-400">{fmtTime(tx.time)}</p>
                          </div>
                        </div>
                        <span className="font-bold text-sm text-violet-700">+{fmt(tx.amount)}</span>
                      </div>
                    ))}
                  </div>
                )
              })()}
            </div>
          </div>

          {/* Right: End of Day / Close Shift */}
          <div className="lg:col-span-2 space-y-4">

            {/* Live Reconciliation Summary */}
            <div className="bg-white rounded-3xl shadow-lg shadow-slate-100 border border-slate-100 p-6">
              <h2 className="font-bold text-lg mb-4 flex items-center gap-2">
                <Package size={18} className="text-slate-400" /> Ringkasan Shift
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-2 border-b border-slate-50">
                  <span className="text-slate-500">Saldo Awal</span>
                  <span className="font-bold">{fmt(shift.startingCash)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-50">
                  <span className="text-emerald-600">+ Kas Masuk (Tunai)</span>
                  <span className="font-bold text-emerald-600">+{fmt(totalCashIn)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-50">
                  <span className="text-violet-600">+ Non-Tunai</span>
                  <span className="font-bold text-violet-600">+{fmt(totalNonCash)}</span>
                </div>
                <div className="flex justify-between py-2 border-b border-slate-50">
                  <span className="text-red-500">- Kas Keluar</span>
                  <span className="font-bold text-red-500">-{fmt(totalCashOut)}</span>
                </div>
                <div className="flex justify-between py-3 bg-teal-50 rounded-xl px-3 mt-1">
                  <span className="font-bold text-teal-800">Ekspektasi Laci</span>
                  <span className="font-black text-teal-700">{fmt(shift.expectedCash)}</span>
                </div>
                <div className="flex justify-between py-2">
                  <span className="font-bold text-slate-700">Total Penjualan</span>
                  <span className="font-black text-slate-800">{fmt(totalCashIn + totalNonCash)}</span>
                </div>
              </div>
            </div>

            {/* Close Shift Panel */}
            <div className="bg-white rounded-3xl shadow-lg shadow-slate-100 border border-slate-100 p-6 sticky top-6">
              <h2 className="font-bold text-lg mb-1 flex items-center gap-2">
                <Lock size={18} className="text-rose-500" /> Tutup Shift (End of Day)
              </h2>
              <p className="text-xs text-slate-400 mb-5">Lakukan rekonsiliasi kas sebelum menutup shift.</p>

              {closeStep === "idle" && (
                <div className="space-y-3">
                  <button
                    onClick={() => setShowCashCount(true)}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-slate-800/20"
                  >
                    <Calculator size={16} /> Hitung Uang Fisik
                  </button>
                  <button
                    onClick={() => setCloseStep("confirm")}
                    className="w-full py-3 bg-gradient-to-r from-rose-500 to-pink-500 hover:from-rose-600 hover:to-pink-600 text-white rounded-2xl font-bold transition-all flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20"
                  >
                    <Lock size={16} /> Input Manual & Tutup
                  </button>
                </div>
              )}

              {closeStep === "confirm" && (
                <div className="space-y-3">
                  <div className="p-3 bg-amber-50 border border-amber-100 rounded-xl text-xs text-amber-700 font-medium">
                    ⚠️ Pastikan semua transaksi sudah selesai sebelum menutup shift.
                  </div>
                  <label className="block text-sm font-bold text-slate-700">Uang Fisik di Laci (Rp)</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-sm">Rp</span>
                    <input
                      type="number" autoFocus
                      placeholder="Nominal aktual di laci"
                      value={actualCash}
                      onChange={e => setActualCash(e.target.value ? Number(e.target.value) : "")}
                      className="w-full pl-10 pr-4 py-3 rounded-xl border-2 border-rose-200 focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 outline-none transition-all font-bold"
                    />
                  </div>

                  {actualCash !== "" && (
                    <div className={`p-3 rounded-xl text-center text-sm font-bold ${Number(actualCash) === shift.expectedCash ? 'bg-emerald-50 text-emerald-700' : Number(actualCash) < shift.expectedCash ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}>
                      Selisih: {Number(actualCash) >= shift.expectedCash ? '+' : ''}{fmt(Number(actualCash) - shift.expectedCash)}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button onClick={() => setCloseStep("idle")} className="py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold transition-all">
                      Batal
                    </button>
                    <button
                      onClick={handleCloseShift}
                      disabled={closingShift || actualCash === ""}
                      className="py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2"
                    >
                      {closingShift ? <Loader2 className="animate-spin w-4 h-4" /> : <Lock size={14} />}
                      Tutup Shift
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
