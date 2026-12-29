export function validateStockTransferReceipt(
  sentQuantity: number,
  receivedQuantity: number,
  isContinuousWeight: boolean,
  notes: string
): string | null {
  if (!Number.isFinite(sentQuantity) || sentQuantity <= 0 || !Number.isFinite(receivedQuantity) || receivedQuantity < 0) {
    return "Jumlah diterima tidak valid."
  }
  if (receivedQuantity > sentQuantity) {
    return "Jumlah diterima tidak boleh melebihi jumlah yang dikirim."
  }
  if (!isContinuousWeight && !Number.isInteger(receivedQuantity)) {
    return "Jumlah diterima harus berupa bilangan bulat."
  }
  if (receivedQuantity !== sentQuantity && !notes.trim()) {
    return "Catatan wajib diisi jika jumlah diterima berbeda dari jumlah kirim."
  }
  return null
}
