import Reservation from "@/model/reservation"

/** Durasi standar satu reservasi (menit). */
export const DEFAULT_RESERVATION_MINUTES = 90
/** Jam operasional untuk booking publik, dalam menit sejak tengah malam. */
export const SERVICE_OPEN_MINUTES = 10 * 60
export const SERVICE_CLOSE_MINUTES = 21 * 60
/** Booking publik minimal 30 menit ke depan dan maksimal 30 hari ke depan. */
export const MIN_LEAD_MINUTES = 30
export const MAX_ADVANCE_DAYS = 30
export const MAX_PARTY_SIZE = 20
/** Satu rombongan waitlist diperkirakan menempati meja selama 15 menit. */
export const WAITLIST_MINUTES_PER_PARTY = 15
/** Reservasi online maksimal 3 kali per nomor telepon per hari. */
export const PUBLIC_BOOKING_MAX_PER_DAY = 3

/** Status reservasi yang benar-benar memakai meja pada rentang waktunya. */
export const ACTIVE_RESERVATION_STATUSES = ["pending", "confirmed", "seated"] as const

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60)
  const minutes = total % 60
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
}

/** "2026-12-10" + "19:30" → Date lokal server. */
export function parseBookingDateTime(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null
  const parsed = new Date(`${date}T${time}:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Aturan waktu untuk booking publik. Staf tidak dibatasi (bisa input reservasi hari ini). */
export function validateBookingTime(start: Date, now: Date = new Date()): string | null {
  if (start.getTime() < now.getTime() + MIN_LEAD_MINUTES * 60_000) {
    return `Waktu reservasi minimal ${MIN_LEAD_MINUTES} menit dari sekarang.`
  }
  if (start.getTime() > now.getTime() + MAX_ADVANCE_DAYS * 86_400_000) {
    return `Reservasi hanya bisa dibuat maksimal ${MAX_ADVANCE_DAYS} hari ke depan.`
  }
  const minutes = start.getHours() * 60 + start.getMinutes()
  if (minutes < SERVICE_OPEN_MINUTES || minutes > SERVICE_CLOSE_MINUTES) {
    return `Reservasi hanya dilayani antara ${formatMinutes(SERVICE_OPEN_MINUTES)} dan ${formatMinutes(SERVICE_CLOSE_MINUTES)}.`
  }
  return null
}

export function reservationEnd(start: Date, durationMinutes = DEFAULT_RESERVATION_MINUTES): Date {
  return new Date(start.getTime() + durationMinutes * 60_000)
}

export function estimateWaitMinutes(activeWaiting: number, availableTables: number): number {
  if (activeWaiting <= 0) return 0
  if (availableTables >= activeWaiting) return 5
  return (activeWaiting - availableTables + 1) * WAITLIST_MINUTES_PER_PARTY
}

export interface TableConflict {
  id: string
  customerName: string
  reservedAt: Date
  durationMinutes: number
}

/**
 * Cari reservasi aktif yang rentang waktunya bertabrakan dengan [start, end)
 * pada meja yang sama. Meja kosong (tableId "") berarti reservasi tanpa meja
 * dan tidak pernah dianggap bentrok.
 */
export async function findTableConflict(params: {
  accountId: string
  branchId: string
  tableId: string
  start: Date
  end: Date
  excludeId?: string
}): Promise<TableConflict | null> {
  if (!params.tableId) return null

  const filter: Record<string, unknown> = {
    accountId: params.accountId,
    branchId: params.branchId,
    tableId: params.tableId,
    status: { $in: ACTIVE_RESERVATION_STATUSES },
    reservedAt: { $lt: params.end },
    $expr: {
      $gt: [
        {
          $add: [
            "$reservedAt",
            { $multiply: [{ $ifNull: ["$durationMinutes", DEFAULT_RESERVATION_MINUTES] }, 60_000] },
          ],
        },
        params.start,
      ],
    },
  }
  if (params.excludeId) filter._id = { $ne: params.excludeId }

  const conflict = await Reservation.findOne(filter).sort({ reservedAt: 1 }).lean()
  if (!conflict) return null

  return {
    id: String(conflict._id),
    customerName: String(conflict.customerName || "tamu lain"),
    reservedAt: new Date(conflict.reservedAt),
    durationMinutes: Number(conflict.durationMinutes || DEFAULT_RESERVATION_MINUTES),
  }
}

export function describeConflict(conflict: TableConflict): string {
  const start = conflict.reservedAt.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })
  const end = reservationEnd(conflict.reservedAt, conflict.durationMinutes).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  })
  return `Meja ini sudah dipesan ${conflict.customerName} pada ${start}–${end}.`
}
