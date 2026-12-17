import type { Metadata } from "next";
import { OrderCheckForm } from "./order-check-form";

export const metadata: Metadata = {
  title: "Cek pesanan",
  robots: { index: false },
};

export default function OrderCheckPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-[28px]">Cek pesanan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Masukkan kode order dan nomor WhatsApp / email yang dipakai saat memesan. Keduanya harus cocok.
        </p>
      </div>
      <OrderCheckForm />
    </div>
  );
}
