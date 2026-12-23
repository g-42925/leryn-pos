export type OrderType = "dine-in" | "take-away"

export const ORDER_TYPES: OrderType[] = ["dine-in", "take-away"]

export function isOrderType(value: unknown): value is OrderType {
  return value === "dine-in" || value === "take-away"
}

// Menu lama tanpa field allowedOrderTypes dianggap boleh untuk keduanya.
export function menuAllowsOrderType(menu: any, orderType?: string | null): boolean {
  if (!isOrderType(orderType)) return true
  const list = menu?.allowedOrderTypes
  if (!Array.isArray(list) || list.length === 0) return true
  return list.includes(orderType)
}

// Mengembalikan daftar tipe yang valid (unik, tidak kosong), atau null bila
// nilai tidak diberikan / tidak valid.
export function normalizeAllowedOrderTypes(value: unknown): OrderType[] | null {
  if (!Array.isArray(value)) return null
  const list = Array.from(new Set(value.map(String).filter(isOrderType)))
  return list.length > 0 ? list : null
}

export function orderTypeScopeToAllowed(scope: string): OrderType[] {
  if (scope === "dine-in") return ["dine-in"]
  if (scope === "take-away") return ["take-away"]
  return ["dine-in", "take-away"]
}

export function allowedOrderTypesToScope(list: unknown): "both" | OrderType {
  const normalized = normalizeAllowedOrderTypes(list)
  if (!normalized || normalized.length === 2) return "both"
  return normalized[0]
}

export function allowedOrderTypesLabel(list: unknown): string {
  const normalized = normalizeAllowedOrderTypes(list)
  if (!normalized || normalized.length === 2) return "Dine In & Take Away"
  return normalized[0] === "dine-in" ? "Dine In" : "Take Away"
}
