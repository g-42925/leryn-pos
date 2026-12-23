"use client"

import { useState, useEffect, useRef } from "react"
import {
  Loader2, History, Clock, ReceiptText, Printer, X, AlertTriangle
} from "lucide-react"
import {
  getShiftSummaryAction, getFullShiftHistoryAction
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
        .bold { font-weight: bold; }
        .center { text-align: center; }
        .title { font-size: 16px; font-weight: bold; text-align:center; margin-bottom:4px; }
        .sub { font-size: 10px; color:#555; text-align:center; margin-bottom:8px; }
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
        <div className="bg-gradient-to-r from-emerald-500 to-teal-600 p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <ReceiptText size={22} />
            <h2 className="font-extrabold text-lg">Laporan End of Day</h2>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={handlePrint} className="flex items-center gap-1.5 px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white text-sm font-bold rounded-xl transition-all">
              <Printer size={14} /> Print
            </button>
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto p-6">
          <div ref={printRef}>
            <div className="title">LAPORAN END OF DAY</div>
            <div className="sub">Rekonsiliasi Kas Shift</div>
            <div className="divider" />
            <div className="space-y-1 text-sm text-slate-600">
              <div className="flex justify-between"><span>Dibuka</span><span className="font-semibold">{fmtTime(shift?.openedAt)}</span></div>
              <div className="flex justify-between"><span>Ditutup</span><span className="font-semibold">{fmtTime(shift?.closedAt || new Date())}</span></div>
              <div className="flex justify-between"><span>Durasi</span><span className="font-semibold">{fmtDuration(shift?.openedAt, shift?.closedAt)}</span></div>
              {summary?.orderCount !== undefined && (
                <div className="flex justify-between"><span>Total Order Selesai</span><span className="font-semibold">{summary.orderCount} order</span></div>
              )}
            </div>
            <div className="my-4 border-t border-dashed border-slate-200" />
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Rekonsiliasi Kas Tunai</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Saldo Awal</span><span className="font-bold">{fmt(shift?.startingCash || 0)}</span></div>
              <div className="flex justify-between"><span className="text-emerald-600">+ Kas Masuk Tunai</span><span className="font-bold text-emerald-600">+{fmt(totalCashIn)}</span></div>
              <div className="flex justify-between"><span className="text-red-500">- Kas Keluar</span><span className="font-bold text-red-500">-{fmt(totalCashOut)}</span></div>
              <div className="flex justify-between pt-2 border-t border-slate-100"><span className="font-bold text-slate-700">Ekspektasi di Laci</span><span className="font-black text-teal-700">{fmt(shift?.expectedCash || 0)}</span></div>
              <div className="flex justify-between"><span className="font-bold text-slate-700">Aktual (Hitungan Fisik)</span><span className="font-black">{fmt(shift?.actualCash || 0)}</span></div>
              <div className={`flex justify-between p-3 rounded-xl font-bold text-base ${diff === 0 ? 'bg-emerald-50 text-emerald-700' : diff > 0 ? 'bg-blue-50 text-blue-700' : 'bg-red-50 text-red-700'}`}>
                <span>Selisih Kas</span><span>{diff >= 0 ? '+' : ''}{fmt(diff)}</span>
              </div>
            </div>
            <div className="my-4 border-t border-dashed border-slate-200" />
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Penerimaan Non-Tunai</p>
            <div className="space-y-2 text-sm">
              {Object.entries(payBreakdown).filter(([m]) => m !== 'cash').map(([method, amount]) => (
                <div key={method} className="flex justify-between">
                  <span className="text-slate-500">{METHOD_LABEL[method] || method}</span>
                  <span className="font-bold text-violet-700">+{fmt(amount)}</span>
                </div>
              ))}
              {totalNonCash === 0 && <div className="text-slate-400 text-xs text-center py-2">Tidak ada penerimaan non-tunai</div>}
              <div className="flex justify-between pt-2 border-t border-slate-100"><span className="font-bold text-slate-700">Total Non-Tunai</span><span className="font-black text-violet-700">{fmt(totalNonCash)}</span></div>
            </div>
            <div className="my-4 border-t border-dashed border-slate-200" />
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Ringkasan Total</p>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Penerimaan Tunai (bersih)</span><span className="font-bold text-emerald-600">{fmt(totalCashIn)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Penerimaan Non-Tunai</span><span className="font-bold text-violet-600">{fmt(totalNonCash)}</span></div>
              <div className="flex justify-between p-3 rounded-xl bg-slate-800 text-white font-black text-base mt-1">
                <span>Total Penjualan Shift</span><span>{fmt(totalCashIn + totalNonCash)}</span>
              </div>
            </div>
          </div>
          {diff !== 0 && (
            <div className={`mt-4 p-4 rounded-2xl flex items-start gap-3 ${diff < 0 ? 'bg-red-50 text-red-700 border border-red-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <p className="text-sm font-medium">
                {diff < 0
                  ? `Ada kekurangan ${fmt(Math.abs(diff))} di laci. Mohon periksa struk kasir dan otorisasi manajer.`
                  : `Ada kelebihan ${fmt(diff)} di laci. Pastikan tidak ada double entry.`}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Kelompokkan shift berdasarkan tanggal kalender ───────────────────────────
function groupShiftsByDate(shifts: any[]): [string, any[]][] {
  const groups: Record<string, any[]> = {}
  for (const s of shifts) {
    const date = new Date(s.closedAt)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
    if (!groups[key]) groups[key] = []
    groups[key].push(s)
  }
  return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a))
}

function fmtDateLabel(dateKey: string) {
  const [y, m, d] = dateKey.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric"
  })
}

// ─── Card per Hari ────────────────────────────────────────────────────────────
function shiftStats(s: any) {
  const cashIn = (s.cashDrawerTransactions || []).filter((t: any) => t.type === "in").reduce((a: number, t: any) => a + (t.amount || 0), 0)
  const cashOut = (s.cashDrawerTransactions || []).filter((t: any) => t.type === "out").reduce((a: number, t: any) => a + (t.amount || 0), 0)
  const nonCash = (s.nonCashTransactions || []).reduce((a: number, t: any) => a + (t.amount || 0), 0)
  const expectedCash = s.expectedCash ?? ((s.startingCash || 0) + cashIn - cashOut)
  const diff = s.difference ?? ((s.actualCash || 0) - expectedCash)
  return { cashIn, cashOut, nonCash, sales: cashIn + nonCash, expectedCash, diff }
}

function fmtHour(d: string | Date) {
  return new Date(d).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
}

function DayGroupCard({
  dateKey, shifts, onViewReport, loadingReport,
}: {
  dateKey: string
  shifts: any[]
  onViewReport: (id: string) => void
  loadingReport: boolean
}) {
  // Urutkan kronologis: shift 1 = shift paling awal di hari itu.
  const ordered = [...shifts].sort(
    (a, b) => new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime()
  )
  const stats = ordered.map(shiftStats)
  const sum = (pick: (s: ReturnType<typeof shiftStats>) => number) =>
    stats.reduce((acc, s) => acc + pick(s), 0)

  const openingCash = ordered[0]?.startingCash || 0
  const totalCashIn = sum((s) => s.cashIn)
  const totalCashOut = sum((s) => s.cashOut)
  const totalNonCash = sum((s) => s.nonCash)
  const totalSales = totalCashIn + totalNonCash
  const totalExpected = sum((s) => s.expectedCash)
  const totalActual = ordered.reduce((acc, s) => acc + (s.actualCash || 0), 0)
  const totalDiff = sum((s) => s.diff)

  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden hover:shadow-md transition-shadow">
      <div className="px-5 pt-5 pb-4">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center text-teal-600 border border-teal-100 shrink-0">
              <History size={18} />
            </div>
            <div>
              <p className="text-sm font-extrabold text-slate-800">{fmtDateLabel(dateKey)}</p>
              <p className="text-xs text-slate-500">
                {ordered.length} shift &middot; {fmtHour(ordered[0].openedAt)} – {fmtHour(ordered[ordered.length - 1].closedAt)}
              </p>
            </div>
          </div>
          <span className={`text-xs font-bold px-3 py-1 rounded-full whitespace-nowrap ${totalDiff < 0 ? "bg-red-100 text-red-700" : totalDiff > 0 ? "bg-blue-100 text-blue-700" : "bg-emerald-100 text-emerald-700"}`}>
            Selisih: {totalDiff >= 0 ? "+" : ""}{fmt(totalDiff)}
          </span>
        </div>

        <div className="rounded-xl bg-slate-800 text-white px-4 py-3 mb-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-300 tracking-wide">Total Penjualan Hari Ini</p>
            <p className="text-lg font-black">{fmt(totalSales)}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase font-bold text-slate-300 tracking-wide">Total Kas Masuk</p>
            <p className="text-sm font-bold text-emerald-300">{fmt(totalCashIn)}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center bg-slate-50 p-3 rounded-xl border border-slate-100 mb-3">
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Tunai</p>
            <p className="font-bold text-emerald-700 text-sm">{fmt(totalCashIn)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Non-Tunai</p>
            <p className="font-bold text-violet-700 text-sm">{fmt(totalNonCash)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Kas Keluar</p>
            <p className="font-bold text-red-600 text-sm">{fmt(totalCashOut)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400 mb-1">Selisih</p>
            <p className={`font-bold text-sm ${totalDiff < 0 ? "text-red-600" : totalDiff > 0 ? "text-blue-600" : "text-emerald-700"}`}>
              {totalDiff >= 0 ? "+" : ""}{fmt(totalDiff)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-lg border border-slate-100 px-2 py-2">
            <p className="text-[9px] uppercase font-bold text-slate-400">Kas Awal Hari</p>
            <p className="font-bold text-slate-700">{fmt(openingCash)}</p>
          </div>
          <div className="rounded-lg border border-slate-100 px-2 py-2">
            <p className="text-[9px] uppercase font-bold text-slate-400">Ekspektasi Laci</p>
            <p className="font-bold text-teal-700">{fmt(totalExpected)}</p>
          </div>
          <div className="rounded-lg border border-slate-100 px-2 py-2">
            <p className="text-[9px] uppercase font-bold text-slate-400">Aktual Laci</p>
            <p className="font-bold text-slate-700">{fmt(totalActual)}</p>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 px-5 pb-4 pt-4">
        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider mb-2">
          Rincian per Shift
        </p>
        <div className="space-y-2">
          {ordered.map((s, idx) => {
            const st = stats[idx]
            return (
              <div key={s._id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-[11px] font-black flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-700">
                        Shift {idx + 1} &middot; {fmtHour(s.openedAt)} – {fmtHour(s.closedAt)}
                      </p>
                      <p className="text-[10px] text-slate-400">Durasi {fmtDuration(s.openedAt, s.closedAt)}</p>
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${st.diff < 0 ? "bg-red-100 text-red-600" : st.diff > 0 ? "bg-blue-100 text-blue-600" : "bg-emerald-100 text-emerald-600"}`}>
                    {st.diff >= 0 ? "+" : ""}{fmt(st.diff)}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs mb-2 bg-white p-2 rounded-lg border border-slate-100">
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Kas Awal</p>
                    <p className="font-bold text-slate-600 text-[11px]">{fmt(s.startingCash)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Tunai</p>
                    <p className="font-bold text-emerald-700 text-[11px]">{fmt(st.cashIn)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Non-Tunai</p>
                    <p className="font-bold text-violet-700 text-[11px]">{fmt(st.nonCash)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold text-slate-400">Aktual</p>
                    <p className="font-bold text-slate-600 text-[11px]">{fmt(s.actualCash)}</p>
                  </div>
                </div>
                <button
                  onClick={() => onViewReport(s._id)}
                  disabled={loadingReport}
                  className="w-full py-2 text-xs font-bold text-teal-700 bg-white hover:bg-teal-50 rounded-lg border border-teal-100 transition-colors flex items-center justify-center gap-1.5"
                >
                  {loadingReport ? <Loader2 size={13} className="animate-spin" /> : <ReceiptText size={13} />}
                  Lihat Laporan Detail Shift {idx + 1}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function ShiftPage() {
  const [loading, setLoading] = useState(true)
  const [history, setHistory] = useState<any[]>([])
  const [shiftSummary, setShiftSummary] = useState<any>(null)
  const [showReport, setShowReport] = useState(false)
  const [loadingReport, setLoadingReport] = useState(false)

  useEffect(() => {
    const loadHistory = async () => {
      setLoading(true)
      const res = await getFullShiftHistoryAction(20)
      if (res.success) setHistory(res.data || [])
      setLoading(false)
    }
    loadHistory()
  }, [])

  const handleViewReport = async (shiftId: string) => {
    setLoadingReport(true)
    const res = await getShiftSummaryAction(shiftId)
    if (res.success) { setShiftSummary(res.data); setShowReport(true) }
    setLoadingReport(false)
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full min-h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-16 h-16 rounded-2xl bg-teal-500/10 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-teal-600 animate-spin" />
          </div>
          <p className="text-slate-500 font-medium">Memuat riwayat shift...</p>
        </div>
      </div>
    )
  }

  const groupedHistory = groupShiftsByDate(history)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-teal-50/30 p-6 sm:p-10">
      {showReport && shiftSummary && (
        <EndOfDayReport summary={shiftSummary} shiftData={shiftSummary?.shift} onClose={() => setShowReport(false)} />
      )}
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-10">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-teal-400 to-emerald-500 flex items-center justify-center mx-auto mb-5 shadow-2xl shadow-teal-500/30">
            <History size={40} className="text-white" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mb-2">Riwayat Shift</h1>
          <p className="text-slate-500">Ringkasan transaksi dari shift-shift sebelumnya.</p>
        </div>
        <div className="space-y-4">
          {groupedHistory.length === 0 ? (
            <p className="text-center text-sm text-slate-400 p-10 bg-white rounded-3xl shadow-sm border border-slate-100">Belum ada riwayat shift.</p>
          ) : (
            groupedHistory.map(([dateKey, shifts]) => (
              <DayGroupCard
                key={dateKey}
                dateKey={dateKey}
                shifts={shifts}
                onViewReport={handleViewReport}
                loadingReport={loadingReport}
              />
            ))
          )}
        </div>
      </div>
    </div>
  )
}
