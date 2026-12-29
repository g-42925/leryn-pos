interface PoNumberRow {
  poNumber?: string
}

interface PoNumberModel {
  find(
    filter: Record<string, unknown>,
    projection: Record<string, 1>
  ): {
    lean(): PromiseLike<PoNumberRow[]>
  }
}

export async function generatePoNumber(
  model: PoNumberModel,
  accountId: string,
  date: Date,
  dateField = "createdAt"
): Promise<string> {
  const year = String(date.getFullYear()).slice(-2)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  const datePrefix = `${year}${month}${day}`

  const dayStart = new Date(date)
  dayStart.setHours(0, 0, 0, 0)
  const dayEnd = new Date(dayStart)
  dayEnd.setDate(dayEnd.getDate() + 1)

  const rows = await model.find(
    {
      accountId,
      [dateField]: { $gte: dayStart, $lt: dayEnd },
    },
    { poNumber: 1 }
  ).lean()

  const pattern = new RegExp(`^PO-${datePrefix}(\\d+)$`)
  let sequence = 0
  for (const row of rows) {
    const match = String(row.poNumber || "").match(pattern)
    if (match) sequence = Math.max(sequence, Number(match[1]) || 0)
  }

  return `PO-${datePrefix}${String(sequence + 1).padStart(3, "0")}`
}
