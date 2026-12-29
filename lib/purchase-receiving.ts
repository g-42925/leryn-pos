interface PurchaseReceiptHistory {
  quantity?: number
}

interface PurchaseReceiptProgress {
  quantity?: number
  receivedQuantity?: number | null
  usageQty?: number
  receipts?: PurchaseReceiptHistory[]
}

interface PurchaseItemQuantity {
  isContinuousWeight?: boolean
  conversionValue?: number
}

export function getPurchaseReceivedQuantity(
  purchase: PurchaseReceiptProgress,
  item?: PurchaseItemQuantity
): number {
  const receiptQuantity = Array.isArray(purchase.receipts)
    ? purchase.receipts.reduce((total, receipt) => total + Number(receipt.quantity || 0), 0)
    : 0
  const usageQty = Number(purchase.usageQty)
  let receivedFromUsage = 0
  if (Number.isFinite(usageQty) && usageQty > 0) {
    if (item?.isContinuousWeight) {
      const conversionValue = Number(item.conversionValue)
      if (Number.isFinite(conversionValue) && conversionValue >= 1) {
        receivedFromUsage = usageQty / conversionValue
      }
    } else {
      receivedFromUsage = usageQty
    }
  }

  if (receiptQuantity > 0 || receivedFromUsage > 0) {
    return Math.max(receiptQuantity, receivedFromUsage)
  }

  if (purchase.receivedQuantity !== undefined &&
      purchase.receivedQuantity !== null &&
      Number.isFinite(Number(purchase.receivedQuantity))) {
    return Number(purchase.receivedQuantity)
  }

  return 0
}
