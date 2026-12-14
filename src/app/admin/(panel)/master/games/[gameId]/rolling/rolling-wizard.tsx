"use client";

import { ArrowLeftIcon, RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { FormField } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { addDaysToDateString, formatDateLabel, formatRupiah } from "@/lib/format";
import { PATCH_VERSION_RE, SERVICE_TYPE_LABELS } from "@/lib/validation/master";
import { executeRollingAction, previewRollingAction, type RollingPreviewItem } from "../../actions";

type Props = {
  gameId: number;
  oldPatch: { patchId: number; version: string; startDate: string };
};

type EditableItem = RollingPreviewItem & { editName: string; editPrice: string };

const trimDecimal = (value: string | null) => (value === null ? "" : value.replace(/\.00$/, ""));
const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

export function RollingWizard({ gameId, oldPatch }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [newVersion, setNewVersion] = useState("");
  const [startDate, setStartDate] = useState("");
  const [items, setItems] = useState<EditableItem[] | null>(null);
  const [errors, setErrors] = useState<{ version?: string; startDate?: string }>({});

  const loadPreview = () => {
    const nextErrors: typeof errors = {};
    if (!PATCH_VERSION_RE.test(newVersion.trim())) nextErrors.version = "Versi berformat angka, mis. 4.9.";
    if (newVersion.trim() === oldPatch.version) nextErrors.version = "Versi baru harus berbeda.";
    if (!startDate) nextErrors.startDate = "Tanggal mulai wajib diisi.";
    else if (startDate <= oldPatch.startDate)
      nextErrors.startDate = `Harus setelah ${formatDateLabel(oldPatch.startDate)}.`;
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    startTransition(async () => {
      const result = await previewRollingAction(oldPatch.patchId, newVersion.trim());
      if (!result.ok) return void toast.error(result.error);
      setItems(
        (result.data ?? []).map((item) => ({ ...item, editName: item.newName, editPrice: trimDecimal(item.price) })),
      );
    });
  };

  const updateItem = (productId: number, patch: Partial<EditableItem>) =>
    setItems((current) => current?.map((item) => (item.productId === productId ? { ...item, ...patch } : item)) ?? null);

  const invalidItems = (items ?? []).filter(
    (item) =>
      item.editName.trim() === "" ||
      (!item.isManualPrice && (!MONEY_RE.test(item.editPrice.trim()) || Number(item.editPrice) <= 0)),
  );

  const execute = () =>
    startTransition(async () => {
      if (!items) return;
      const result = await executeRollingAction({
        oldPatchId: oldPatch.patchId,
        newVersion: newVersion.trim(),
        startDate,
        items: items.map((item) => ({
          productId: item.productId,
          productName: item.editName.trim(),
          price: item.isManualPrice ? null : item.editPrice.trim(),
        })),
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message ?? "Rolling patch selesai.");
      router.push(`/admin/master/games/${gameId}`);
    });

  if (items === null) {
    return (
      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle>1. Patch baru</CardTitle>
          <CardDescription>
            Patch {oldPatch.version} akan ditutup (nonaktif). Produk aktif di patch {oldPatch.version} disalin ke patch
            baru. Produk tanpa patch tidak berubah.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Versi baru" htmlFor="newVersion" error={errors.version}>
              <Input
                id="newVersion"
                placeholder="mis. 4.9"
                value={newVersion}
                maxLength={10}
                aria-invalid={!!errors.version}
                onChange={(e) => setNewVersion(e.target.value)}
              />
            </FormField>
            <FormField
              label="Tanggal mulai"
              htmlFor="startDate"
              error={errors.startDate}
              hint={startDate ? `Patch ${oldPatch.version} berakhir ${formatDateLabel(addDaysToDateString(startDate, -1))}.` : undefined}
            >
              <Input
                id="startDate"
                type="date"
                value={startDate}
                aria-invalid={!!errors.startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </FormField>
          </div>
          <div>
            <Button onClick={loadPreview} disabled={pending}>
              {pending ? "Memuat..." : "Lihat pratinjau"}
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          2. Pratinjau: {oldPatch.version} &rarr; {newVersion.trim()} ({items.length} produk)
        </CardTitle>
        <CardDescription>
          Periksa nama dan harga produk baru. Nama sudah diganti otomatis bila memuat &quot;{oldPatch.version}&quot;.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Produk lama</TableHead>
              <TableHead>Nama baru</TableHead>
              <TableHead>Harga baru (Rp)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-muted-foreground">
                  Tidak ada produk aktif di patch {oldPatch.version}. Rolling tetap membuat patch baru.
                </TableCell>
              </TableRow>
            ) : null}
            {items.map((item) => (
              <TableRow key={item.productId}>
                <TableCell className="min-w-48">
                  <p>{item.productName}</p>
                  <p className="text-xs text-muted-foreground">
                    {item.categoryName} · {SERVICE_TYPE_LABELS[item.serviceType]} ·{" "}
                    {item.isManualPrice ? "harga manual" : formatRupiah(item.price)}
                  </p>
                </TableCell>
                <TableCell className="min-w-56">
                  <Input
                    value={item.editName}
                    maxLength={150}
                    aria-label={`Nama baru untuk ${item.productName}`}
                    aria-invalid={item.editName.trim() === ""}
                    onChange={(e) => updateItem(item.productId, { editName: e.target.value })}
                  />
                </TableCell>
                <TableCell className="min-w-36">
                  {item.isManualPrice ? (
                    <Badge variant="warning">Harga manual</Badge>
                  ) : (
                    <Input
                      value={item.editPrice}
                      inputMode="decimal"
                      aria-label={`Harga baru untuk ${item.productName}`}
                      aria-invalid={!MONEY_RE.test(item.editPrice.trim()) || Number(item.editPrice) <= 0}
                      onChange={(e) => updateItem(item.productId, { editPrice: e.target.value })}
                    />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {invalidItems.length > 0 ? (
          <p className="px-3 text-[13px] text-destructive">
            {invalidItems.length} produk belum valid (nama kosong atau harga bukan angka &gt; 0).
          </p>
        ) : null}
        <div className="flex flex-wrap gap-2 px-3">
          <Button variant="outline" onClick={() => setItems(null)} disabled={pending}>
            <ArrowLeftIcon /> Ubah versi/tanggal
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button disabled={pending || invalidItems.length > 0}>
                <RefreshCwIcon /> Jalankan rolling patch
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Jalankan rolling patch?</DialogTitle>
                <DialogDescription asChild>
                  <ul className="list-disc space-y-1 pl-5">
                    <li>
                      Patch {newVersion.trim()} dibuat dan menjadi patch aktif mulai {formatDateLabel(startDate)}.
                    </li>
                    <li>Patch {oldPatch.version} dan semua produknya dinonaktifkan.</li>
                    <li>{items.length} produk disalin ke patch baru, termasuk isi paket.</li>
                  </ul>
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Batal</Button>
                </DialogClose>
                <Button onClick={execute} disabled={pending}>
                  {pending ? "Memproses..." : "Ya, jalankan"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );
}
