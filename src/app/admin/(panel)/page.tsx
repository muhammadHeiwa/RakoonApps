import { redirect } from "next/navigation";

// Dashboard owner & daftar pesanan menyusul; sementara arahkan ke master data.
export default function AdminHomePage() {
  redirect("/admin/master/products");
}
