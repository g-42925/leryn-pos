"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { PieChart, Loader2, ArrowUpRight, TrendingUp, DollarSign, ShoppingBag, Store, Receipt } from "lucide-react"
import useGlobalState from "@/store/global"
import { getBranchesAction } from "@/app/actions/manage-branch"
import { getReportDashboardDataAction } from "@/app/actions/report"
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
      } catch (err: any) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    fetchReport()
  }, [accountId, branchId, startDate, endDate])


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
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link href="/admin-dashboard" className="text-sm font-medium text-slate-500 hover:text-indigo-600 transition-colors">
                &larr; Back to Dashboard
              </Link>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight">Reporting & Analytics</h1>
            <p className="text-slate-500 dark:text-slate-400 mt-2">Pantau performa penjualan dan tren restoran Anda.</p>
          </div>
          <div className="h-14 w-14 bg-gradient-to-tr from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 transform rotate-3">
            <PieChart size={28} />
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
