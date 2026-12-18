"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { ProductImage } from "@/components/catalog/product-image";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SERVICE_TYPES } from "@/lib/constants";
import { handleActionResult } from "@/lib/form-result";
import { PROGRESS_TRACKING_LABELS } from "@/lib/progress";
import {
  productSchema,
  SERVICE_TYPE_LABELS,
  TRACKING_OPTIONS,
  unitForServiceType,
  type ProductInput,
} from "@/lib/validation/master";
import { createProductAction, updateProductAction } from "./actions";

export type CategoryOption = { categoryId: number; categoryName: string; depth: number; effectiveActive: boolean };
export type PatchOption = { patchId: number; version: string; isActive: number };

type Props = {
  gameId: number;
  categories: CategoryOption[];
  patches: PatchOption[];
  /** Diisi saat mengubah produk. */
  productId?: number;
  defaultValues: ProductInput;
};

export function ProductForm({ gameId, categories, patches, productId, defaultValues }: Props) {
  const router = useRouter();
  const form = useForm({ resolver: zodResolver(productSchema), defaultValues });
  const { errors, isSubmitting, isDirty } = form.formState;
  const [serviceType, isManualPrice, progressTracking, imageUrl] = useWatch({
    control: form.control,
    name: ["serviceType", "isManualPrice", "progressTracking", "imageUrl"],
  });
  const imagePreview = imageUrl?.trim().startsWith("https://") ? imageUrl.trim() : null;
  const trackingOptions = TRACKING_OPTIONS[serviceType];
  const unitLabel = unitForServiceType(serviceType) === "day" ? "hari" : "item";

  const onSubmit = form.handleSubmit(async () => {
    const values = form.getValues();
    if (productId) {
      const result = await updateProductAction(productId, values);
      if (handleActionResult(form, result)) {
        form.reset(values);
        router.refresh();
      }
      return;
    }
    const result = await createProductAction(values);
    if (handleActionResult(form, result) && result.ok) {
      // Paket langsung ke halaman ubah agar isinya bisa diatur.
      router.push(
        values.serviceType === "package" && result.data
          ? `/admin/master/products/${result.data}`
          : `/admin/master/products?game=${gameId}&category=${values.categoryId}`,
      );
    }
  });

  return (
    <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2" noValidate>
      <FormField label="Nama produk" htmlFor="productName" error={errors.productName?.message} className="md:col-span-2">
        <Input id="productName" maxLength={150} aria-invalid={!!errors.productName} {...form.register("productName")} />
      </FormField>

      <FormField label="Kategori" htmlFor="categoryId" error={errors.categoryId?.message}>
        <NativeSelect id="categoryId" aria-invalid={!!errors.categoryId} {...form.register("categoryId")}>
          <option value="">Pilih kategori</option>
          {categories.map((c) => (
            <option key={c.categoryId} value={c.categoryId}>
              {"  ".repeat(c.depth)}
              {c.categoryName}
              {c.effectiveActive ? "" : " (nonaktif)"}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <FormField
        label="Patch"
        htmlFor="patchId"
        error={errors.patchId?.message}
        hint="Produk ber-patch ikut rolling patch. Tanpa patch = tidak tersentuh."
      >
        <NativeSelect id="patchId" {...form.register("patchId")}>
          <option value="">Tanpa patch</option>
          {patches.map((p) => (
            <option key={p.patchId} value={p.patchId}>
              {p.version}
              {p.isActive ? " (aktif)" : ""}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <FormField
        label="Tipe layanan"
        htmlFor="serviceType"
        error={errors.serviceType?.message}
        hint={`Satuan: per ${unitLabel}.`}
      >
        <NativeSelect
          id="serviceType"
          {...form.register("serviceType", {
            // Pelacakan progres ikut menyesuaikan pilihan yang sah untuk tipe layanan baru.
            onChange: (event) => {
              const options = TRACKING_OPTIONS[event.target.value as keyof typeof TRACKING_OPTIONS];
              const current = form.getValues("progressTracking");
              if (!current || !options.includes(current)) form.setValue("progressTracking", options[0], { shouldDirty: true });
            },
          })}
        >
          {SERVICE_TYPES.map((type) => (
            <option key={type} value={type}>
              {SERVICE_TYPE_LABELS[type]}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <FormField
        label={`Minimal qty (${unitLabel})`}
        htmlFor="minQty"
        error={errors.minQty?.message}
        hint={serviceType === "duration" ? "Mis. daily minimal 7 hari." : undefined}
      >
        <Input id="minQty" type="number" min={1} inputMode="numeric" aria-invalid={!!errors.minQty} {...form.register("minQty")} />
      </FormField>

      <FormField
        label="Pelacakan progres"
        htmlFor="progressTracking"
        error={errors.progressTracking?.message}
        hint={
          progressTracking === "weekly"
            ? "Satu konfirmasi per minggu; qty = jumlah minggu."
            : progressTracking === "daily"
              ? "Satu catatan per hari (kalender)."
              : serviceType === "package"
                ? "Isi paket dilacak sesuai produknya masing-masing."
                : "Hanya status item."
        }
        className="md:col-span-2"
      >
        <NativeSelect id="progressTracking" className="max-w-60" disabled={trackingOptions.length === 1} {...form.register("progressTracking")}>
          {trackingOptions.map((tracking) => (
            <option key={tracking} value={tracking}>
              {PROGRESS_TRACKING_LABELS[tracking]}
            </option>
          ))}
        </NativeSelect>
      </FormField>

      <div className="flex flex-col gap-3 rounded-control border border-border p-3 md:col-span-2">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox {...form.register("isManualPrice")} />
          Harga manual (diisi admin saat order, mis. joki build)
        </label>
        {!isManualPrice ? (
          <FormField
            label={`Harga per ${unitLabel} (Rp)`}
            htmlFor="price"
            error={errors.price?.message}
            hint="Angka saja tanpa titik ribuan, mis. 35000."
          >
            <Input id="price" inputMode="decimal" className="max-w-60" aria-invalid={!!errors.price} {...form.register("price")} />
          </FormField>
        ) : null}
      </div>

      <FormField
        label="Estimasi jam per unit (opsional)"
        htmlFor="estimatedHours"
        error={errors.estimatedHours?.message}
      >
        <Input id="estimatedHours" inputMode="decimal" aria-invalid={!!errors.estimatedHours} {...form.register("estimatedHours")} />
      </FormField>

      <FormField label="Deskripsi (opsional)" htmlFor="description" error={errors.description?.message} className="md:col-span-2">
        <Textarea id="description" rows={3} {...form.register("description")} />
      </FormField>

      <FormField
        label="URL gambar (opsional)"
        htmlFor="imageUrl"
        error={errors.imageUrl?.message}
        hint="Tampil di pricelist. Harus https://. Tidak ikut disalin saat rolling patch."
        className="md:col-span-2"
      >
        <div className="flex items-start gap-3">
          <Input
            id="imageUrl"
            type="url"
            inputMode="url"
            placeholder="https://contoh.com/gambar.webp"
            aria-invalid={!!errors.imageUrl}
            {...form.register("imageUrl")}
          />
          {imagePreview ? (
            <ProductImage key={imagePreview} src={imagePreview} alt="Pratinjau gambar produk" className="aspect-video w-28 shrink-0 rounded-control border border-border" />
          ) : null}
        </div>
      </FormField>

      <Controller
        control={form.control}
        name="isActive"
        render={({ field }) => (
          <div className="flex items-center gap-3 rounded-control border border-border p-3 md:col-span-2">
            <Switch
              id="isActive"
              checked={field.value}
              onCheckedChange={field.onChange}
              onBlur={field.onBlur}
              ref={field.ref}
              aria-describedby="isActive-hint"
            />
            <div className="flex flex-col">
              <label htmlFor="isActive" className="cursor-pointer text-sm font-medium">
                {field.value ? "Aktif" : "Nonaktif"}
              </label>
              <span id="isActive-hint" className="text-xs text-muted-foreground">
                {field.value
                  ? "Tampil di pricelist dan bisa dipilih saat input order."
                  : "Tidak tampil di pricelist dan tidak bisa dipilih saat input order."}
              </span>
            </div>
          </div>
        )}
      />

      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={isSubmitting || (!!productId && !isDirty)}>
          {isSubmitting ? "Menyimpan..." : productId ? "Simpan perubahan" : "Tambah produk"}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push(`/admin/master/products?game=${gameId}`)}>
          Kembali
        </Button>
      </div>
    </form>
  );
}
