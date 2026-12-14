"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Reservation from "@/model/reservation"
import Table from "@/model/table"
import Customer from "@/model/customer"
import LoyaltyTransaction from "@/model/loyalty-transaction"
import { branch } from "@/model/branch"
import { guardBranch, UNAUTHORIZED } from "@/lib/action-guard"
import { logAudit } from "@/lib/audit"
import crypto from "crypto"
import {
  DEFAULT_RESERVATION_MINUTES,
  describeConflict,
  estimateWaitMinutes,
  findTableConflict,
  reservationEnd,
} from "@/lib/reservation"

export async function listReservationsAction(accountId: string, branchId: string, dateISO?: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const match: Record<string, unknown> = { accountId, branchId }
    if (dateISO) {
      const start = new Date(`${dateISO}T00:00:00`)
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000)
      match.reservedAt = { $gte: start, $lt: end }
    }

    const rows = await Reservation.find(match).sort({ reservedAt: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(rows)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function createReservationAction(accountId: string, branchId: string, payload: {
  customerName: string
  phone?: string
  partySize: number
  reservedAt: string
  tableId?: string
  durationMinutes?: number
  notes?: string
}) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    const name = (payload.customerName || "").trim()
    if (!name) return { success: false, message: "Nama pelanggan wajib diisi." }
    const partySize = Number(payload.partySize)
    if (!Number.isFinite(partySize) || partySize < 1) {
      return { success: false, message: "Jumlah tamu tidak valid." }
    }
    const reservedAt = new Date(payload.reservedAt)
    if (Number.isNaN(reservedAt.getTime())) {
      return { success: false, message: "Waktu reservasi tidak valid." }
    }

    await connectToDatabase()

    const durationMinutes = payload.durationMinutes || DEFAULT_RESERVATION_MINUTES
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
        end: reservationEnd(reservedAt, durationMinutes),
      })
      if (conflict) {
        return { success: false, message: `${describeConflict(conflict)} Pilih meja lain atau ubah jam.` }
      }
    }

    const reservation = await Reservation.create({
      accountId,
      branchId,
      tableId: payload.tableId || "",
      tableName,
      customerName: name,
      phone: (payload.phone || "").trim(),
      partySize,
      reservedAt,
      durationMinutes,
      notes: payload.notes || "",
      status: "pending",
      source: "staff",
      createdBy: scope.accountId,
      createdByName: "",
    })

    // Dua staf bisa menyimpan di detik yang sama; dokumen dengan _id lebih besar
    // mengalah supaya satu meja tidak pernah terisi dua reservasi.
    if (payload.tableId) {
      const rival = await findTableConflict({
        accountId,
        branchId,
        tableId: payload.tableId,
        start: reservedAt,
        end: reservationEnd(reservedAt, durationMinutes),
        excludeId: String(reservation._id),
      })
      if (rival && rival.id < String(reservation._id)) {
        await Reservation.deleteOne({ _id: reservation._id })
        return { success: false, message: `${describeConflict(rival)} Pilih meja lain atau ubah jam.` }
      }
    }

    await logAudit({
      accountId,
      branchId,
      action: "reservation.created",
      entity: "reservation",
      entityId: String(reservation._id),
      details: { customerName: name, partySize, reservedAt, tableName },
    })

    return { success: true, data: JSON.parse(JSON.stringify(reservation.toObject())) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function updateReservationStatusAction(
  accountId: string,
  branchId: string,
  reservationId: string,
  status: "pending" | "confirmed" | "seated" | "completed" | "cancelled"
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const reservation = await Reservation.findOne({ _id: reservationId, accountId, branchId })
    if (!reservation) return { success: false, message: "Reservasi tidak ditemukan." }

    reservation.status = status
    await reservation.save()

    // Tamu duduk: tandai meja terisi bila meja ditentukan
    if (status === "seated" && reservation.tableId) {
      await Table.updateOne(
        { _id: reservation.tableId, accountId, branchId },
        { $set: { status: "occupied" } }
      )
    }
    if ((status === "completed" || status === "cancelled") && reservation.tableId) {
      await Table.updateOne(
        { _id: reservation.tableId, accountId, branchId, status: "occupied" },
        { $set: { status: "available" } }
      )
    }

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Buat (sekali) token link booking publik milik satu cabang. */
export async function ensureReserveTokenAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const cabang = await branch.findOne({ _id: branchId, accountId })
    if (!cabang) return { success: false, message: "Cabang tidak ditemukan." }

    if (!cabang.reserveToken) {
      cabang.reserveToken = crypto.randomBytes(16).toString("hex")
      await cabang.save()
    }

    return {
      success: true,
      data: { token: cabang.reserveToken, reservationOpen: cabang.reservationOpen !== false },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Buka/tutup kanal booking publik tanpa menghapus linknya. */
export async function setReservationOpenAction(accountId: string, branchId: string, open: boolean) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const cabang = await branch.updateOne({ _id: branchId, accountId }, { $set: { reservationOpen: open } })
    if (cabang.matchedCount === 0) return { success: false, message: "Cabang tidak ditemukan." }

    await logAudit({
      accountId,
      branchId,
      action: open ? "reservation.channel_open" : "reservation.channel_closed",
      entity: "branch",
      entityId: branchId,
      details: {},
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

async function refreshWaitlistEstimates(accountId: string, branchId: string) {
  const [waiting, availableTables] = await Promise.all([
    Reservation.find({ accountId, branchId, status: "waiting" }).sort({ createdAt: 1 }).lean(),
    Table.countDocuments({ accountId, branchId, status: "available" }),
  ])

  for (let index = 0; index < waiting.length; index += 1) {
    await Reservation.updateOne(
      { _id: waiting[index]._id },
      { $set: { estimatedWaitMinutes: estimateWaitMinutes(index + 1, availableTables) } }
    )
  }

  return { waiting: waiting.length, availableTables }
}

export async function listWaitlistAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const [rows, availableTables] = await Promise.all([
      Reservation.find({ accountId, branchId, status: "waiting" }).sort({ createdAt: 1 }).lean(),
      Table.countDocuments({ accountId, branchId, status: "available" }),
    ])

    return {
      success: true,
      data: { rows: JSON.parse(JSON.stringify(rows)), availableTables },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Daftarkan tamu walk-in ke antrean; nomor antre dan estimasi dihitung dari kondisi meja. */
export async function addWaitlistEntryAction(
  accountId: string,
  branchId: string,
  payload: { customerName: string; phone?: string; partySize: number; notes?: string }
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    const name = (payload.customerName || "").trim()
    if (!name) return { success: false, message: "Nama tamu wajib diisi." }
    const partySize = Number(payload.partySize)
    if (!Number.isFinite(partySize) || partySize < 1) {
      return { success: false, message: "Jumlah tamu tidak valid." }
    }

    await connectToDatabase()

    const startOfDay = new Date()
    startOfDay.setHours(0, 0, 0, 0)
    const lastInQueue = await Reservation.findOne({
      accountId,
      branchId,
      queueNumber: { $gt: 0 },
      createdAt: { $gte: startOfDay },
    })
      .sort({ queueNumber: -1 })
      .lean()

    const entry = await Reservation.create({
      accountId,
      branchId,
      tableId: "",
      tableName: "",
      customerName: name,
      phone: (payload.phone || "").trim(),
      partySize,
      reservedAt: new Date(),
      durationMinutes: DEFAULT_RESERVATION_MINUTES,
      status: "waiting",
      source: "staff",
      queueNumber: (lastInQueue?.queueNumber || 0) + 1,
      notes: payload.notes || "",
      createdBy: scope.accountId,
      createdByName: "",
    })

    await refreshWaitlistEstimates(accountId, branchId)

    await logAudit({
      accountId,
      branchId,
      action: "waitlist.joined",
      entity: "reservation",
      entityId: String(entry._id),
      details: { customerName: name, partySize, queueNumber: entry.queueNumber },
    })

    return { success: true, data: { id: String(entry._id), queueNumber: entry.queueNumber } }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Panggil tamu dari antrean dan dudukkan di meja yang dipilih. */
export async function seatWaitlistAction(
  accountId: string,
  branchId: string,
  reservationId: string,
  tableId: string
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    if (!tableId) return { success: false, message: "Pilih meja untuk tamu ini." }

    await connectToDatabase()

    const entry = await Reservation.findOne({ _id: reservationId, accountId, branchId, status: "waiting" })
    if (!entry) return { success: false, message: "Antrean tidak ditemukan atau sudah diproses." }

    const table = await Table.findOne({ _id: tableId, accountId, branchId })
    if (!table) return { success: false, message: "Meja tidak ditemukan." }

    const now = new Date()
    const conflict = await findTableConflict({
      accountId,
      branchId,
      tableId,
      start: now,
      end: reservationEnd(now, entry.durationMinutes || DEFAULT_RESERVATION_MINUTES),
      excludeId: String(entry._id),
    })
    if (conflict) {
      return { success: false, message: `Meja ${table.name} masih dipesan untuk reservasi lain. ${describeConflict(conflict)}` }
    }

    entry.status = "seated"
    entry.tableId = tableId
    entry.tableName = table.name
    entry.reservedAt = now
    await entry.save()

    await Table.updateOne({ _id: tableId, accountId, branchId }, { $set: { status: "occupied" } })
    await refreshWaitlistEstimates(accountId, branchId)

    await logAudit({
      accountId,
      branchId,
      action: "waitlist.seated",
      entity: "reservation",
      entityId: String(entry._id),
      details: { customerName: entry.customerName, tableName: table.name },
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function listLoyaltyAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    await connectToDatabase()
    const [customers, transactions] = await Promise.all([
      Customer.find({ accountId }).sort({ loyaltyPoints: -1 }).limit(200).lean(),
      LoyaltyTransaction.find({ accountId }).sort({ createdAt: -1 }).limit(100).lean(),
    ])

    return {
      success: true,
      data: {
        customers: JSON.parse(JSON.stringify(customers)),
        transactions: JSON.parse(JSON.stringify(transactions)),
      },
    }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function adjustPointsAction(
  accountId: string,
  branchId: string,
  customerId: string,
  points: number,
  note: string
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    const delta = Math.trunc(Number(points))
    if (!Number.isFinite(delta) || delta === 0) {
      return { success: false, message: "Jumlah poin tidak valid." }
    }

    await connectToDatabase()
    const customer = await Customer.findOne({ _id: customerId, accountId })
    if (!customer) return { success: false, message: "Pelanggan tidak ditemukan." }

    const next = Math.max(0, (customer.loyaltyPoints || 0) + delta)
    customer.loyaltyPoints = next
    await customer.save()

    await LoyaltyTransaction.create({
      accountId,
      branchId,
      customerId: customer._id,
      type: "adjust",
      points: delta,
      balanceAfter: next,
      note: note || "Penyesuaian manual",
    })

    await logAudit({
      accountId,
      branchId,
      action: "loyalty.adjusted",
      entity: "customer",
      entityId: String(customer._id),
      details: { delta, balanceAfter: next, note },
    })

    return { success: true, data: { loyaltyPoints: next } }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
