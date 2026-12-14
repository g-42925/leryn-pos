"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { PieChart, Loader2, ArrowUpRight, TrendingUp, DollarSign, ShoppingBag, Store, Receipt, Download } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getReportDashboardDataAction, getProfitReportAction, getTaxReportAction, getBranchComparisonAction } from "@/app/actions/report"
import RevenueChart from "./RevenueChart"

export default function ReportDashboardPage() {
  const { accountId, role, branch: userBranch, hasHydrated } = useGlobalState()
  const isSuperadmin = role === 'superadmin'

  const [branches, setBranches] = useState<any[]>([])
  const [branchId, setBranchId] = useState("")
  
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  // Date range filters (default to last 30 days)
  const [startDate, setStartDate] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() - 30)
    return d.toISOString().split("T")[0]
  })
  const [endDate, setEndDate] = useState(() => {
    const d = new Date()
    return d.toISOString().split("T")[0]
  })

  const [reportData, setReportData] = useState<any>(null)
  const [profitData, setProfitData] = useState<any>(null)
  const [taxData, setTaxData] = useState<any>(null)
  const [branchComparison, setBranchComparison] = useState<any[]>([])

  useEffect(() => {
    if (hasHydrated && accountId) {
      // Fetch branches for branch selector
      getBranchesAction(accountId).then(res => {
        if (res.success) {
          setBranches(res.data || [])
          if (!isSuperadmin && userBranch) {
            setBranchId(userBranch)
          } else if (res.data && res.data.length > 0) {
            setBranchId(res.data[0]._id)
          }
        }
      })
    } else if (hasHydrated && !accountId) {
      setLoading(false)
    }
  }, [accountId, hasHydrated, isSuperadmin, userBranch])

  useEffect(() => {
    const fetchReport = async () => {
      if (!accountId || !branchId || !startDate || !endDate) return
      setLoading(true)
      setError("")
      try {
        const result = await getReportDashboardDataAction(accountId, branchId, startDate, endDate)
        if (result.success) {
          setReportData(result.data)
        } else {
          setError(result.message ?? "Terjadi kesalahan.")
        }

        // HPP & laba kotor dihitung terpisah karena butuh data harga pokok bahan.
        const profit = await getProfitReportAction(accountId, branchId, startDate, endDate)
        if (profit.success) {
          setProfitData(profit.data)
        } else {
          setProfitData(null)
        }

        // PPN & perbandingan cabang: pajak adalah titipan, jadi dilaporkan terpisah.
        const tax = await getTaxReportAction(accountId, branchId, startDate, endDate)
        if (tax.success) setTaxData(tax.data)
        else setTaxData(null)

        if (isSuperadmin) {
          const comparison = await getBranchComparisonAction(accountId, startDate, endDate)
          setBranchComparison(comparison.success && comparison.data ? comparison.data.rows : [])
        }
      } catch (err: any) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchReport()
  }, [accountId, branchId, startDate, endDate])


  const escapeCsv = (value: unknown) => {
    const s = String(value ?? "")
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }

  const downloadCsv = () => {
    if (!reportData) return
    const rows: (string | number)[][] = []

    rows.push(["Laporan Penjualan"])
    rows.push(["Cabang", branches.find((b: any) => b._id === branchId)?.name ?? branchId])
    rows.push(["Periode", `${startDate} s.d. ${endDate}`])
    rows.push([])

    const s = reportData.summary ?? {}
    rows.push(["Ringkasan"])
    rows.push(["Metrik", "Nilai"])
    rows.push(["Total Pendapatan", Math.round(s.totalRevenue ?? 0)])
    rows.push(["Pendapatan Bersih", Math.round(s.netRevenue ?? 0)])
    rows.push(["Total Transaksi", s.totalOrders ?? 0])
    rows.push(["Rata-rata per Transaksi", Math.round(s.averageOrderValue ?? 0)])
    rows.push(["Total Pajak", Math.round(s.totalTax ?? 0)])
    rows.push(["Total Service Charge", Math.round(s.totalServiceCharge ?? 0)])
    rows.push(["Total Diskon", Math.round(s.totalDiscount ?? 0)])
    if (profitData) {
      rows.push(["HPP", profitData.hpp ?? 0])
      rows.push(["Laba Kotor", profitData.grossProfit ?? 0])
      rows.push(["Margin (%)", profitData.marginPercentage ?? 0])
    }
    rows.push([])

    rows.push(["Tren Pendapatan Harian"])
    rows.push(["Tanggal", "Pendapatan"])
    ;(reportData.revenueTrend ?? []).forEach((d: any) => rows.push([d.date, Math.round(d.revenue ?? 0)]))
    rows.push([])

    rows.push(["Menu Terlaris"])
    rows.push(["Menu", "Jumlah Terjual", "Pendapatan"])
    ;(reportData.topItems ?? []).forEach((i: any) => rows.push([i.name, i.quantity ?? 0, Math.round(i.revenue ?? 0)]))
    rows.push([])

    rows.push(["Metode Pembayaran"])
    rows.push(["Metode", "Jumlah Transaksi", "Nominal"])
    ;(reportData.paymentBreakdown ?? []).forEach((p: any) => rows.push([p.method, p.count ?? 0, Math.round(p.amount ?? 0)]))
    rows.push([])

    if (taxData?.breakdown?.length) {
      rows.push(["Rincian Pajak (setoran)"])
      rows.push(["Jenis Pajak", "Jumlah Transaksi", "Nominal"])
      taxData.breakdown.forEach((t: any) => rows.push([t.name, t.orderCount ?? 0, Math.round(t.amount ?? 0)]))
      rows.push(["Total Pajak Tersimpan", "", Math.round(taxData.totalTax ?? 0)])
      rows.push([])
    }

    if (branchComparison.length) {
      rows.push(["Perbandingan Cabang"])
      rows.push(["Cabang", "Transaksi", "Pendapatan", "Rata-rata / Transaksi"])
      branchComparison.forEach((b: any) =>
        rows.push([b.branchName, b.orders, Math.round(b.revenue), Math.round(b.averageOrderValue)])
      )
    }

    const csv = rows.map((r) => r.map(escapeCsv).join(",")).join("\r\n")
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `laporan-${startDate}_${endDate}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (!hasHydrated) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
      </div>
    )
  }

  if (!accountId) {
    return (
      <div className="p-10 text-center text-red-500 font-bold">
        Error: Account ID tidak ditemukan. Harap login ulang.
      </div>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-50 p-6 sm:p-10 font-sans">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-semibold text-slate-700 dark:text-slate-300 hover:text-indigo-600 transition-colors">
                &larr; Back to Dashboard
              </Link>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">Reporting & Analytics</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Pantau performa penjualan dan tren restoran Anda.</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={downloadCsv}
              disabled={!reportData || loading}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 transition-colors"
            >
              <Download size={18} />
              Ekspor CSV
            </button>
            <div className="h-14 w-14 bg-gradient-to-tr from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform rotate-3">
              <PieChart size={28} />
            </div>
          </div>
        </header>

        {/* Filters Section */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row gap-4 items-end">
          <div className="space-y-2 w-full sm:w-auto flex-1">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Store size={16} className="text-indigo-500" />
              Pilih Cabang
            </label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none transition-all appearance-none"
              disabled={!isSuperadmin}
            >
              {branches.map((b: any) => (
                <option key={b._id} value={b._id} className="dark:bg-slate-900">
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          
          <div className="space-y-2 w-full sm:w-auto">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Tanggal Mulai</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
            />
          </div>
          
          <div className="space-y-2 w-full sm:w-auto">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-300">Tanggal Selesai</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
            />
          </div>
        </section>

        {error && (
          <div className="p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-xl text-sm font-medium border border-red-200 dark:border-red-800">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="animate-spin w-10 h-10 text-indigo-600" />
          </div>
        ) : reportData ? (
          <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                  <DollarSign size={80} className="text-emerald-500" />
                </div>
                <div className="h-10 w-10 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 rounded-lg flex items-center justify-center mb-4">
                  <DollarSign size={20} />
                </div>
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Total Pendapatan</p>
                <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                  Rp {reportData.summary.totalRevenue.toLocaleString('id-ID')}
                </h3>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                  <ShoppingBag size={80} className="text-blue-500" />
                </div>
                <div className="h-10 w-10 bg-blue-100 dark:bg-blue-900/50 text-blue-600 rounded-lg flex items-center justify-center mb-4">
                  <ShoppingBag size={20} />
                </div>
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Total Pesanan</p>
                <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                  {reportData.summary.totalOrders}
                </h3>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                  <TrendingUp size={80} className="text-purple-500" />
                </div>
                <div className="h-10 w-10 bg-purple-100 dark:bg-purple-900/50 text-purple-600 rounded-lg flex items-center justify-center mb-4">
                  <TrendingUp size={20} />
                </div>
                <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Rata-rata Pesanan (AOV)</p>
                <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">
                  Rp {Math.round(reportData.summary.averageOrderValue).toLocaleString('id-ID')}
                </h3>
              </div>
            </div>

            {/* HPP & Laba Kotor */}
            {profitData && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">HPP (Harga Pokok Penjualan)</p>
                  <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                    Rp {profitData.hpp.toLocaleString('id-ID')}
                  </h3>
                  {!profitData.costComplete && (
                    <p className="text-xs text-amber-600 mt-2">
                      {profitData.missingCost.length} bahan belum punya harga pokok — HPP masih di bawah nilai sebenarnya.
                    </p>
                  )}
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                    Laba Kotor ({profitData.marginPercentage}%)
                  </p>
                  <h3 className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                    Rp {profitData.grossProfit.toLocaleString('id-ID')}
                  </h3>
                  {profitData.refunded > 0 && (
                    <p className="text-xs text-slate-500 mt-2">Termasuk refund Rp {profitData.refunded.toLocaleString('id-ID')}</p>
                  )}
                </div>
              </div>
            )}

            {/* Laporan PPN: pajak adalah titipan pelanggan, bukan pendapatan */}
            {taxData && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-bold mb-1 flex items-center gap-2">
                  <Receipt size={20} className="text-amber-500" />
                  Laporan Pajak (PPN)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Pajak yang dipungut dari pelanggan pada periode ini — untuk dasar setoran, bukan pendapatan restoran.
                </p>
                <div className="flex flex-wrap items-baseline gap-6">
                  <div>
                    <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">Total pajak terkumpul</p>
                    <p className="text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                      Rp {Math.round(taxData.totalTax ?? 0).toLocaleString('id-ID')}
                    </p>
                  </div>
                  {(taxData.breakdown ?? []).map((t: any) => (
                    <div key={t.name}>
                      <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                        {t.name} · {t.orderCount} transaksi
                      </p>
                      <p className="text-lg font-bold tabular-nums text-slate-700 dark:text-slate-200">
                        Rp {Math.round(t.amount ?? 0).toLocaleString('id-ID')}
                      </p>
                    </div>
                  ))}
                </div>
                {(!taxData.breakdown || taxData.breakdown.length === 0) && (
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">Tidak ada pajak pada periode ini.</p>
                )}
              </div>
            )}

            {/* Perbandingan cabang, khusus superadmin */}
            {isSuperadmin && branchComparison.length > 0 && (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Store size={20} className="text-sky-500" />
                  Perbandingan Cabang
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm min-w-[480px]">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2 font-semibold">Cabang</th>
                        <th className="py-2 font-semibold text-right">Transaksi</th>
                        <th className="py-2 font-semibold text-right">Pendapatan</th>
                        <th className="py-2 font-semibold text-right">Rata-rata / Transaksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {branchComparison.map((b: any) => (
                        <tr key={b.branchId}>
                          <td className="py-2.5 font-semibold text-slate-900 dark:text-white">{b.branchName}</td>
                          <td className="py-2.5 text-right tabular-nums">{b.orders.toLocaleString('id-ID')}</td>
                          <td className="py-2.5 text-right tabular-nums font-bold">
                            Rp {Math.round(b.revenue).toLocaleString('id-ID')}
                          </td>
                          <td className="py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            Rp {Math.round(b.averageOrderValue).toLocaleString('id-ID')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Rincian tagihan: pajak & service charge bukan pendapatan bersih */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
              <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                <Receipt size={20} className="text-indigo-500" />
                Rincian Tagihan
              </h2>
              <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <dt className="text-sm font-semibold text-slate-500 dark:text-slate-400">Penjualan Bersih</dt>
                  <dd className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                    Rp {Math.round(reportData.summary.netRevenue).toLocaleString('id-ID')}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold text-slate-500 dark:text-slate-400">Diskon</dt>
                  <dd className="text-xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                    - Rp {Math.round(reportData.summary.totalDiscount).toLocaleString('id-ID')}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold text-slate-500 dark:text-slate-400">Pajak</dt>
                  <dd className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                    Rp {Math.round(reportData.summary.totalTax).toLocaleString('id-ID')}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold text-slate-500 dark:text-slate-400">Service Charge</dt>
                  <dd className="text-xl font-extrabold tabular-nums text-slate-900 dark:text-white mt-1">
                    Rp {Math.round(reportData.summary.totalServiceCharge).toLocaleString('id-ID')}
                  </dd>
                </div>
              </dl>

              {reportData.paymentBreakdown?.length > 0 && (
                <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-sm font-semibold text-slate-500 dark:text-slate-400 mb-3">Metode Pembayaran</p>
                  <ul className="flex flex-wrap gap-2">
                    {reportData.paymentBreakdown.map((p: { method: string; amount: number; count: number }) => (
                      <li key={p.method} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-sm">
                        <span className="font-semibold capitalize text-slate-700 dark:text-slate-200">{p.method}</span>
                        <span className="ml-2 tabular-nums text-slate-500 dark:text-slate-400">
                          Rp {Math.round(p.amount).toLocaleString('id-ID')} · {p.count} trx
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Revenue Chart */}
              <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <TrendingUp size={20} className="text-indigo-500" />
                  Tren Pendapatan Harian
                </h2>
                {reportData.revenueTrend.length > 0 ? (
                  <RevenueChart data={reportData.revenueTrend} />
                ) : (
                  <div className="h-[300px] flex items-center justify-center text-slate-500">
                    Belum ada data pendapatan pada rentang tanggal ini.
                  </div>
                )}
              </div>

              {/* Top Items Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col">
                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <ArrowUpRight size={20} className="text-rose-500" />
                  Menu Terlaris
                </h2>
                <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar">
                  {reportData.topItems.length > 0 ? (
                    <div className="space-y-4">
                      {reportData.topItems.map((item: any, index: number) => (
                        <div key={item.id} className="flex items-center gap-4 p-3 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${index === 0 ? 'bg-amber-100 text-amber-600' : index === 1 ? 'bg-slate-200 text-slate-600' : index === 2 ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                            {index + 1}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-semibold text-sm truncate">{item.name}</h4>
                            <p className="text-xs text-slate-500">Rp {item.revenue.toLocaleString('id-ID')}</p>
                          </div>
                          <div className="text-right">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400">
                              {item.quantity} terjual
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="h-full flex items-center justify-center text-slate-500 py-10">
                      Belum ada penjualan menu.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </main>
  )
}
