import { NextResponse } from "next/server"
import { connectToDatabase } from "@/lib/mongodb"

export async function GET() {
  try {
    await connectToDatabase()
    const { default: Order } = await import("@/model/order")
    const orders = await (Order as any).find({ status: "draft" })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean()
    return NextResponse.json({
      count: orders.length,
      orders: orders.map((o: any) => ({
        _id: String(o._id),
        orderType: o.orderType,
        tableName: o.tableName,
        pax: o.pax,
        items: (o.items || []).map((it: any) => ({
          menuId: String(it.menuId),
          menuName: it.menuName,
          quantity: it.quantity,
          seat: it.seat,
          notes: it.notes,
          additionals: it.additionals || [],
        })),
      })),
    })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
