/**
 * Daftar kapabilitas staff yang aman diimpor komponen klien
 * (tanpa dependensi server seperti mongodb/session).
 */

export type StaffCapability =
  | "void_order"
  | "refund_order"
  | "apply_discount"
  | "manage_shift"
  | "view_report"

export const STAFF_CAPABILITIES: { id: StaffCapability; label: string; description: string }[] = [
  { id: "void_order", label: "Batalkan pesanan", description: "Void pesanan yang sudah aktif atau sudah dibayar." },
  { id: "refund_order", label: "Refund pesanan", description: "Mengembalikan uang untuk pesanan yang sudah selesai." },
  { id: "apply_discount", label: "Beri diskon", description: "Diskon manual per item dan promo saat checkout." },
  { id: "manage_shift", label: "Kelola shift & kas", description: "Buka/tutup shift dan catat kas masuk/keluar." },
  { id: "view_report", label: "Lihat laporan", description: "Melihat laporan penjualan cabang." },
]

export const DEFAULT_CAPABILITIES: Record<string, StaffCapability[]> = {
  kasir: ["void_order", "refund_order", "apply_discount", "manage_shift"],
  waitress: ["apply_discount"],
  dapur: [],
  bar: [],
}

export const ALL_CAPABILITY_IDS = STAFF_CAPABILITIES.map((c) => c.id)
