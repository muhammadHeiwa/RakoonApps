"use client";

import { useState } from "react";
import { FormField } from "@/components/form-field";
import { RupiahInput } from "@/components/rupiah-input";
import { formatRupiah } from "@/lib/format";
import { isValidCustomerTip, TIP_PRESETS, TIP_RULE } from "@/lib/tip";

const CUSTOM = "custom";
const chipClass =
  "relative inline-flex min-h-11 cursor-pointer items-center rounded-pill border border-border bg-surface px-4 text-sm font-medium hover:bg-muted has-checked:border-primary has-checked:bg-primary-soft has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

/** Pilihan tip opsional. `onChange(null)` = nominal lain belum diisi dengan benar. */
export function TipPicker({ onChange }: { onChange: (tip: number | null) => void }) {
  const [choice, setChoice] = useState("0");
  const [custom, setCustom] = useState(0);
  const customValid = custom > 0 && isValidCustomerTip(custom);

  const pick = (value: string) => {
    setChoice(value);
    if (value === CUSTOM) onChange(customValid ? custom : null);
    else onChange(Number(value));
  };

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-[13px] font-medium">Tambah tip untuk penjoki? (opsional)</legend>
      <div className="flex flex-wrap gap-2">
        {[...TIP_PRESETS.map(String), CUSTOM].map((value) => (
          <label key={value} className={chipClass}>
            <input
              type="radio"
              name="tip-choice"
              value={value}
              checked={choice === value}
              onChange={() => pick(value)}
              className="sr-only"
            />
            {value === "0" ? "Tanpa tip" : value === CUSTOM ? "Nominal lain" : formatRupiah(Number(value))}
          </label>
        ))}
      </div>
      {choice === CUSTOM ? (
        <FormField label="Nominal tip" htmlFor="tip-custom" error={custom > 0 && !customValid ? TIP_RULE : undefined} hint={TIP_RULE}>
          <RupiahInput
            id="tip-custom"
            defaultAmount={custom}
            onAmountChange={(amount) => {
              setCustom(amount);
              onChange(amount > 0 && isValidCustomerTip(amount) ? amount : null);
            }}
            aria-invalid={custom > 0 && !customValid}
            className="h-11 tabular-nums"
          />
        </FormField>
      ) : null}
    </fieldset>
  );
}
