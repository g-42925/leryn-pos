/**
 * Aturan loyalitas murni (tanpa database) supaya mudah diuji.
 *
 * Default: 1 poin untuk setiap Rp10.000 belanja, dan 1 poin bernilai Rp100
 * saat ditukar.
 */
export const DEFAULT_RUPIAH_PER_POINT = 10_000
export const DEFAULT_POINT_VALUE = 100

export function computeEarnedPoints(totalAmount: number, rupiahPerPoint = DEFAULT_RUPIAH_PER_POINT): number {
  if (!Number.isFinite(totalAmount) || totalAmount <= 0) return 0
  if (!Number.isFinite(rupiahPerPoint) || rupiahPerPoint <= 0) return 0
  return Math.floor(totalAmount / rupiahPerPoint)
}

/** Nilai rupiah dari sejumlah poin. */
export function pointsToRupiah(points: number, pointValue = DEFAULT_POINT_VALUE): number {
  if (!Number.isFinite(points) || points <= 0) return 0
  return Math.floor(points) * pointValue
}

/**
 * Batas poin yang boleh ditukar: tidak melebihi saldo, dan tidak melebihi
 * nilai pesanan (tidak boleh menghasilkan tagihan negatif).
 */
export function maxRedeemablePoints(
  balance: number,
  orderTotal: number,
  pointValue = DEFAULT_POINT_VALUE
): number {
  if (!Number.isFinite(balance) || balance <= 0) return 0
  if (!Number.isFinite(orderTotal) || orderTotal <= 0) return 0
  if (pointValue <= 0) return 0
  return Math.min(Math.floor(balance), Math.floor(orderTotal / pointValue))
}

export type LoyaltyTier = "Bronze" | "Silver" | "Gold" | "Platinum"

export function tierForPoints(lifetimePoints: number): LoyaltyTier {
  if (lifetimePoints >= 5000) return "Platinum"
  if (lifetimePoints >= 2000) return "Gold"
  if (lifetimePoints >= 500) return "Silver"
  return "Bronze"
}
