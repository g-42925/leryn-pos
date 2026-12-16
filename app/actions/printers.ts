"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Printer from "@/model/printer"
import Branch from "@/model/branch"
import Order from "@/model/order"
import { guardBranch, UNAUTHORIZED } from "@/lib/action-guard"
import { getStaffSession, getAdminSession } from "@/lib/auth"
import { printOrderTickets } from "@/lib/printer"
import { buildEscPos } from "@/lib/escpos"
import { logAudit } from "@/lib/audit"

export async function listPrintersAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()
    const printers = await Printer.find({ accountId, branchId }).sort({ station: 1, name: 1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(printers)) }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function savePrinterAction(
  accountId: string,
  branchId: string,
  payload: { _id?: string; name: string; host: string; port: number; station: string; enabled: boolean }
) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED

    const name = (payload.name || "").trim()
    const host = (payload.host || "").trim()
    if (!name || !host) return { success: false, message: "Nama dan alamat IP printer wajib diisi." }

    const port = Number(payload.port) || 9100
    if (port < 1 || port > 65535) return { success: false, message: "Port printer tidak valid." }
    if (!["receipt", "kitchen", "bar"].includes(payload.station)) {
      return { success: false, message: "Stasiun printer tidak valid." }
    }

    await connectToDatabase()
    const data = { accountId, branchId, name, host, port, station: payload.station, enabled: !!payload.enabled }

    if (payload._id) {
      const updated = await Printer.findOneAndUpdate(
        { _id: payload._id, accountId, branchId },
        { $set: data },
        { new: true }
      )
      if (!updated) return { success: false, message: "Printer tidak ditemukan." }
    } else {
      await Printer.create(data)
    }

    await logAudit({
      accountId,
      branchId,
      action: payload._id ? "printer.updated" : "printer.created",
      entity: "printer",
      entityId: payload._id || name,
      details: { name, host, port, station: payload.station, enabled: !!payload.enabled },
    })

    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function deletePrinterAction(accountId: string, branchId: string, printerId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()
    await Printer.deleteOne({ _id: printerId, accountId, branchId })
    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

export async function testPrinterAction(accountId: string, branchId: string, printerId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    await connectToDatabase()

    const printer = await Printer.findOne({ _id: printerId, accountId, branchId })
    if (!printer) return { success: false, message: "Printer tidak ditemukan." }

    const bytes = buildEscPos([
      { type: "text", text: "TES PRINTER", align: "center", bold: true, size: "double" },
      { type: "text", text: printer.name, align: "center" },
      { type: "text", text: `Stasiun: ${printer.station}`, align: "center" },
      { type: "separator" },
      { type: "text", text: "Koneksi ESC/POS berhasil." },
      { type: "feed", lines: 2 },
    ])

    const { sendToPrinter } = await import("@/lib/printer")
    await sendToPrinter(printer, bytes)
    return { success: true }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Cari printer thermal: virtual (simulator) dan asli di jaringan lokal (port 9100). */
export async function discoverPrintersAction(accountId: string, branchId: string) {
  try {
    const scope = await guardBranch(accountId, branchId)
    if (!scope) return UNAUTHORIZED
    const { discoverPrinters } = await import("@/lib/printer-discovery")
    const printers = await discoverPrinters()
    return { success: true, data: printers }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}

/** Cetak ulang tiket order (dipakai kasir/KDS). */
export async function printOrderAction(orderId: string, stations?: ("kitchen" | "bar" | "receipt")[]) {
  try {
    const [staffSession, adminSession] = await Promise.all([getStaffSession(), getAdminSession()])
    const session = staffSession || adminSession
    if (!session) return { success: false, message: "Sesi tidak valid." }

    await connectToDatabase()
    const order = await Order.findById(orderId)
    if (!order) return { success: false, message: "Order tidak ditemukan." }
    if (order.accountId !== session.accountId) {
      return { success: false, message: "Order bukan milik akun ini." }
    }

    const branch = await Branch.findById(order.branchId).lean<any>()
    const result = await printOrderTickets({
      order,
      accountId: order.accountId,
      branchId: String(order.branchId),
      branchName: branch?.name,
      stations,
    })

    if (result.sent.length === 0 && result.errors.length > 0) {
      return { success: false, message: result.errors.join("; ") }
    }
    return { success: true, data: result }
  } catch (error: unknown) {
    return { success: false, message: (error as Error).message }
  }
}
