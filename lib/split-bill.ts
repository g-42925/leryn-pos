export interface SeatAllocationInput {
  seatNo: number
  rawSubtotal: number
  paidSubtotal?: number
  paid?: boolean
}

export interface SeatPaymentResult {
  seatNo: number
  subtotal: number
  status: "unpaid" | "paid"
  paidAmount: number
  paidAt: Date | null
}

/**
 * Bagi grand total ke kursi. Kursi yang sudah lunas mempertahankan subtotal
 * lamanya; sisa total dibagi proporsional ke kursi yang belum lunas sehingga
 * jumlah subtotal seluruh kursi selalu sama dengan grand total.
 */
export function allocateSeatPayments(
  seats: SeatAllocationInput[],
  grandTotal: number
): SeatPaymentResult[] {
  if (seats.length === 0) return []

  const paidSeats = seats.filter((seat) => seat.paid)
  const unpaidSeats = seats.filter((seat) => !seat.paid)
  const paidTotal = paidSeats.reduce((sum, seat) => sum + (seat.paidSubtotal || 0), 0)
  const remaining = Math.max(0, grandTotal - paidTotal)

  const unpaidRawTotal = unpaidSeats.reduce((sum, seat) => sum + seat.rawSubtotal, 0)
  let allocated = 0

  return seats.map((seat) => {
    if (seat.paid) {
      const subtotal = seat.paidSubtotal || 0
      return {
        seatNo: seat.seatNo,
        subtotal,
        status: "paid" as const,
        paidAmount: subtotal,
        paidAt: null,
      }
    }

    const indexAmongUnpaid = unpaidSeats.findIndex((s) => s.seatNo === seat.seatNo)
    const isLastUnpaid = indexAmongUnpaid === unpaidSeats.length - 1
    let subtotal: number

    if (unpaidRawTotal > 0) {
      subtotal = isLastUnpaid
        ? remaining - allocated
        : Math.round(remaining * (seat.rawSubtotal / unpaidRawTotal))
      allocated += subtotal
    } else {
      subtotal = isLastUnpaid ? remaining - allocated : 0
      allocated += subtotal
    }

    return {
      seatNo: seat.seatNo,
      subtotal: Math.max(0, subtotal),
      status: "unpaid" as const,
      paidAmount: 0,
      paidAt: null,
    }
  })
}
