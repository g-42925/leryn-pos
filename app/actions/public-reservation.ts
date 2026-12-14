"use server"

import { connectToDatabase } from "@/lib/mongodb"
import { branch } from "@/model/branch"
import Reservation from "@/model/reservation"
import Table from "@/model/table"
import { logAudit } from "@/lib/audit"
import {
  DEFAULT_RESERVATION_MINUTES,
  describeConflict,
  findTableConflict,
  formatMinutes,
  MAX_PARTY_SIZE,
  MIN_LEAD_MINUTES,
  parseBookingDateTime,
  PUBLIC_BOOKING_MAX_PER_DAY,
  reservationEnd,
  SERVICE_CLOSE_MINUTES,
  SERVICE_OPEN_MINUTES,
  validateBookingTime,
} from "@/lib/reservation"

const TOKEN_PATTERN = /^[a-f0-9]{32}$/

async function branchByToken(token: string) {
  if (!token || !TOKEN_PATTERN.test(token)) return null
  await connectToDatabase()
  return branch.findOne({ reserveToken: token })
}

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "")
}

/** Data yang boleh dilihat pelanggan: nama cabang, jam layanan, daftar meja. */
export async function getPublicBookingAction(token: string) {
  try {
    const cabang = await branchByToken(token)
    if (!cabang) return { success: false, message: "Link reservasi tidak dikenali." }

    const tables = await Table.find({ accountId: cabang.accountId, branchId: String(cabang._id) })
      .sort({ name: 1 })
      .lean()

    return {
      success: true,
      data: {
        branchName: cabang.name,
        address: cabang.address || "",
        open: cabang.reservationOpen !== false,
        openTime: formatMinutes(SERVICE_OPEN_MINUTES),
        closeTime: formatMinutes(SERVICE_CLOSE_MINUTES),
        maxPartySize: MAX_PARTY_SIZE,
        minLeadMinutes: MIN_LEAD_MINUTES,
        durationMinutes: DEFAULT_RESERVATION_MINUTES,
        tables: tables.map((t: any) => ({
          id: String(t._id),
          name: String(t.name),
          capacity: Number(t.capacity) || 0,
          status: String(t.status || "available"),
        })),
      },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/**
 * Permintaan reservasi dari pelanggan tanpa login.
 * Tidak ada data internal yang dikembalikan, dan semua aturan dicek ulang di server.
 */
export async function submitPublicReservationAction(
  token: string,
  payload: {
    customerName: string
    phone: string
    partySize: number
    date: string
    time: string
    tableId?: string
    notes?: string
  }
) {
  try {
    const cabang = await branchByToken(token)
    if (!cabang) return { success: false, message: "Link reservasi tidak dikenali." }
    if (cabang.reservationOpen === false) {
      return { success: false, message: "Reservasi online cabang ini sedang ditutup. Silakan hubungi kasir." }
    }

    const accountId = cabang.accountId
    const branchId = String(cabang._id)

    const name = (payload.customerName || "").trim()
    if (name.length < 2) return { success: false, message: "Nama minimal 2 karakter." }
    if (name.length > 80) return { success: false, message: "Nama terlalu panjang." }

    const phone = normalizePhone(payload.phone || "")
    if (phone.length < 8 || phone.length > 16) {
      return { success: false, message: "Nomor HP tidak valid (8–16 digit)." }
    }

    const partySize = Number(payload.partySize)
    if (!Number.isInteger(partySize) || partySize < 1 || partySize > MAX_PARTY_SIZE) {
      return { success: false, message: `Jumlah tamu 1–${MAX_PARTY_SIZE} orang.` }
    }

    const reservedAt = parseBookingDateTime(payload.date, payload.time)
    if (!reservedAt) return { success: false, message: "Tanggal atau jam tidak valid." }

    const timeError = validateBookingTime(reservedAt)
    if (timeError) return { success: false, message: timeError }

    const notes = (payload.notes || "").trim().slice(0, 300)

    // Batas wajar per nomor HP supaya kanal publik tidak dipakai untuk spam.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const recent = await Reservation.countDocuments({
      accountId,
      branchId,
      phone,
      source: "public",
      createdAt: { $gte: since },
    })
    if (recent >= PUBLIC_BOOKING_MAX_PER_DAY) {
      return {
        success: false,
        message: "Nomor ini sudah membuat beberapa reservasi hari ini. Silakan hubungi kasir untuk perubahan.",
      }
    }

    let tableName = ""
    if (payload.tableId) {
      const table = await Table.findOne({ _id: payload.tableId, accountId, branchId })
      if (!table) return { success: false, message: "Meja tidak ditemukan." }
      tableName = table.name

      const conflict = await findTableConflict({
        accountId,
        branchId,
        tableId: payload.tableId,
        start: reservedAt,
        end: reservationEnd(reservedAt, DEFAULT_RESERVATION_MINUTES),
      })
      if (conflict) {
        return { success: false, message: `Meja ${tableName} sudah dipesan pada jam itu. Silakan pilih meja atau jam lain.` }
      }
    }

    const reservation = await Reservation.create({
      accountId,
      branchId,
      tableId: payload.tableId || "",
      tableName,
      customerName: name,
      phone,
      partySize,
      reservedAt,
      durationMinutes: DEFAULT_RESERVATION_MINUTES,
      notes,
      status: "pending",
      source: "public",
      createdBy: "public",
      createdByName: "Booking online",
    })

    // Kalah balapan dengan permintaan lain untuk meja yang sama: yang _id-nya
    // lebih besar mundur supaya meja tidak pernah terisi dua reservasi.
    if (payload.tableId) {
      const rival = await findTableConflict({
        accountId,
        branchId,
        tableId: payload.tableId,
        start: reservedAt,
        end: reservationEnd(reservedAt, DEFAULT_RESERVATION_MINUTES),
        excludeId: String(reservation._id),
      })
      if (rival && rival.id < String(reservation._id)) {
        await Reservation.deleteOne({ _id: reservation._id })
        return { success: false, message: `${describeConflict(rival)} Silakan pilih meja atau jam lain.` }
      }
    }

    await logAudit({
      accountId,
      branchId,
      action: "reservation.public_requested",
      entity: "reservation",
      entityId: String(reservation._id),
      details: { customerName: name, partySize, reservedAt, tableName },
    })

    return {
      success: true,
      data: {
        customerName: name,
        partySize,
        reservedAt: reservedAt.toISOString(),
        tableName,
        durationMinutes: DEFAULT_RESERVATION_MINUTES,
        branchName: cabang.name,
      },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
