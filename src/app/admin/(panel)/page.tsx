import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth/session";

// Halaman awal admin: owner ke dashboard, admin ke daftar pesanan.
export default async function AdminHomePage() {
  const admin = await requireAdmin();
  redirect(admin.role === "owner" ? "/admin/dashboard" : "/admin/orders");
}
