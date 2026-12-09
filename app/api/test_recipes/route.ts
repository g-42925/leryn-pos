import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import Recipe from "@/model/recipe";
import { resolveAdminScope } from "@/lib/auth";

// Endpoint diagnosa: hanya admin yang login, dan hanya resep akunnya sendiri.
export async function GET() {
  const admin = await resolveAdminScope();
  if (!admin) {
    return NextResponse.json({ message: "Tidak terautentikasi" }, { status: 401 });
  }

  await connectToDatabase();
  const recipes = await Recipe.find({ accountId: admin.accountId }).lean();
  return NextResponse.json({
    total: recipes.length,
    recipes: recipes.map((r: any) => ({
      name: r.name,
      branchId: r.branchId,
    })),
  });
}
