"use server"

import { connectToDatabase } from "@/lib/mongodb"
import Promotion from "@/model/promotion"
import { admin as Admin } from "@/model/admin"

export async function getPromotionsAction(accountId: string, branchId: string) {
  try {
    await connectToDatabase()
    const promotions = await Promotion.find({ accountId, branchId }).sort({ createdAt: -1 }).lean()
    return { success: true, data: JSON.parse(JSON.stringify(promotions)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function addPromotionAction(
  accountId: string,
  branchId: string,
  data: {
    name: string;
    description: string;
    code: string;
    discountType: string;
    discountValue: number;
    applyTo: string;
    minPurchaseAmount: number;
    maxDiscountAmount: number;
  }
) {
  try {
    await connectToDatabase()
    const admin = await Admin.findOne({ accountId })
    if (!admin) {
      return { success: false, message: "Akses ditolak. Silakan login kembali." }
    }

    const newPromotion = await Promotion.create({
      accountId,
      branchId,
      ...data
    })

    return { success: true, data: JSON.parse(JSON.stringify(newPromotion)) }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function togglePromotionAction(accountId: string, promotionId: string, isActive: boolean) {
  try {
    await connectToDatabase()
    const admin = await Admin.findOne({ accountId })
    if (!admin) {
      return { success: false, message: "Akses ditolak." }
    }

    const promotion = await Promotion.findOneAndUpdate(
      { _id: promotionId, accountId },
      { isActive },
      { new: true }
    )

    if (!promotion) {
      return { success: false, message: "Promo tidak ditemukan." }
    }

    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}

export async function deletePromotionAction(accountId: string, promotionId: string) {
  try {
    await connectToDatabase()
    const admin = await Admin.findOne({ accountId })
    if (!admin) {
      return { success: false, message: "Akses ditolak." }
    }

    await Promotion.findOneAndDelete({ _id: promotionId, accountId })
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message }
  }
}
