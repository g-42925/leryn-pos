/** Nomor ringkas dan mudah dibaca untuk setiap batch penerimaan PO. */
export function formatReceiptBatchNumber(poNumber: string, sequence: number): string {
  const normalizedPo = String(poNumber || "")
    .trim()
    .replace(/^PO-/i, "")
    .replace(/[^a-z\d-]/gi, "")
    .toUpperCase()
  const safeSequence = Number.isInteger(sequence) && sequence > 0 ? sequence : 1
  return `RCV-${normalizedPo || "PO"}-${String(safeSequence).padStart(2, "0")}`
}