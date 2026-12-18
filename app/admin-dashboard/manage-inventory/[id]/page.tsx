import { redirect } from "next/navigation"

export default function LegacyInventoryTypePage() {
  redirect("/admin-dashboard/manage-inventory")
}
