import { ClipboardList } from "lucide-react"

export default function OrdersPage() {
  return (
    <div className="flex-1 h-full overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 p-6">
      <div className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 shadow-sm">
        <div className="w-20 h-20 bg-blue-100 dark:bg-blue-900/40 text-blue-600 rounded-full flex items-center justify-center mb-6 shadow-inner">
          <ClipboardList size={40} />
        </div>
        <h1 className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 tracking-tight mb-3">
          Menerima Orderan
        </h1>
        <p className="text-slate-500 dark:text-slate-400 max-w-md text-center text-lg">
          Halaman ini khusus untuk Waitress. Fitur untuk menerima dan mencatat pesanan pelanggan akan ditampilkan di sini.
        </p>
      </div>
    </div>
  )
}
