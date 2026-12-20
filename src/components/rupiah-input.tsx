"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { formatRupiahInput } from "@/lib/format";

/**
 * Input nominal yang otomatis berformat Rupiah saat diketik (`Rp25.000`).
 * Nilai form tetap teks berformat; `onAmountChange` memberi angkanya (kosong = 0).
 */
export function RupiahInput({
  defaultAmount = 0,
  onAmountChange,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "onChange" | "value" | "defaultValue" | "type"> & {
  defaultAmount?: number;
  onAmountChange?: (amount: number) => void;
}) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      maxLength={20}
      placeholder="Rp0"
      defaultValue={formatRupiahInput(String(defaultAmount))}
      onChange={(event) => {
        formatField(event.currentTarget);
        onAmountChange?.(Number(event.currentTarget.value.replace(/\D/g, "")));
      }}
      {...props}
    />
  );
}

/** Tulis ulang isi input sebagai Rupiah; kursor tetap di angka yang sama walau titik bertambah/berkurang. */
function formatField(input: HTMLInputElement) {
  const digitsAfterCaret = input.value.slice(input.selectionStart ?? input.value.length).replace(/\D/g, "").length;
  input.value = formatRupiahInput(input.value);
  let caret = input.value.length;
  for (let left = digitsAfterCaret; left > 0 && caret > 0; caret--) {
    if (/\d/.test(input.value[caret - 1]!)) left--;
  }
  input.setSelectionRange(caret, caret);
}
