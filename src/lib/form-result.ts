"use client";

import { toast } from "sonner";
import type { ActionResult } from "./action-result";

/** Bagian form react-hook-form yang dibutuhkan (cocok untuk semua tipe form). */
type ErrorSetter = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setError: (name: any, error: { type: string; message: string }) => void;
};

/**
 * Tampilkan hasil Server Action pada form react-hook-form:
 * sukses -> toast; gagal -> error per field (dari zod di server) + toast.
 * Mengembalikan true bila sukses.
 */
export function handleActionResult(form: ErrorSetter, result: ActionResult<unknown>): boolean {
  if (result.ok) {
    toast.success(result.message ?? "Tersimpan.");
    return true;
  }
  for (const [field, message] of Object.entries(result.fieldErrors ?? {})) {
    form.setError(field, { type: "server", message });
  }
  toast.error(result.error);
  return false;
}
