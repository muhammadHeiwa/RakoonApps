import { redirect } from "next/navigation";

// Dashboard owner menyusul; sementara arahkan ke daftar pesanan.
export default function AdminHomePage() {
  redirect("/admin/orders");
}
