"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { PlusIcon, SearchIcon, Trash2Icon, UserCheckIcon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { formatRupiah } from "@/lib/format";
import { GAME_UID_INPUT_MAX, gameUidSchema } from "@/lib/game-uid";
import { handleActionResult } from "@/lib/form-result";
import { GAME_SERVERS } from "@/lib/status";
import { createOrderSchema, type CreateOrderInput } from "@/lib/validation/order";
import { createOrderAction, findCustomerAction } from "../actions";
import { ProductPicker } from "@/components/catalog/product-picker";
import { needsStartDate, startDateHint } from "@/lib/catalog";
import { estimateSubtotal, unitLabel, type ProductOption } from "../product-select";

type Game = { gameId: number; gameName: string };
type CustomerState =
  | { status: "unknown" }
  | { status: "found"; name: string }
  | { status: "new" };

const emptyItem = (accountKey: string) => ({ accountKey, productId: "", qty: "1", unitPrice: "", startDate: "" });

export function OrderForm({ games, productsByGame }: { games: Game[]; productsByGame: Record<number, ProductOption[]> }) {
  const router = useRouter();
  const nextKey = useRef(2);
  const [customer, setCustomer] = useState<CustomerState>({ status: "unknown" });
  const [lookupPending, startLookup] = useTransition();
  /** UID yang terakhir diisikan otomatis ke akun pertama. */
  const [autoFilledUid, setAutoFilledUid] = useState("");

  const form = useForm({
    resolver: zodResolver(createOrderSchema),
    defaultValues: {
      gameId: String(games[0]?.gameId ?? ""),
      customer: { gameUid: "", customerName: "", tiktokUsername: "" },
      discordUserId: "",
      discordUsername: "",
      setDiscordAsDefault: true,
      estimatedCompletion: "",
      notes: "",
      accounts: [{ key: "1", accountLabel: "Akun 1", gameUid: "", gameServer: "" }],
      items: [emptyItem("1")],
    } as CreateOrderInput,
  });
  const { errors, isSubmitting } = form.formState;
  const accounts = useFieldArray({ control: form.control, name: "accounts" });
  const items = useFieldArray({ control: form.control, name: "items" });
  const [gameId, watchedAccounts, watchedItems] = useWatch({ control: form.control, name: ["gameId", "accounts", "items"] });

  const products = productsByGame[Number(gameId)] ?? [];
  const productById = new Map(products.map((p) => [p.productId, p]));
  const subtotals = (watchedItems ?? []).map((item) =>
    estimateSubtotal(productById.get(Number(item.productId)), String(item.qty), item.unitPrice),
  );
  const total = subtotals.reduce<number>((sum, value) => sum + (value ?? 0), 0);

  /** UID utama juga mengisi UID akun pertama, kecuali admin sudah mengisinya sendiri. */
  const fillFirstAccountUid = (input: string) => {
    const uid = gameUidSchema.safeParse(input);
    const current = form.getValues("accounts.0.gameUid");
    if (!uid.success || (current && current !== autoFilledUid)) return;
    form.setValue("accounts.0.gameUid", uid.data);
    form.clearErrors("accounts.0.gameUid");
    setAutoFilledUid(uid.data);
  };

  const lookupCustomer = () => {
    const gameUid = form.getValues("customer.gameUid");
    if (!gameUid.trim()) return;
    fillFirstAccountUid(gameUid);
    startLookup(async () => {
      const result = await findCustomerAction(gameUid);
      if (!result.ok) {
        form.setError("customer.gameUid", { type: "server", message: result.error });
        return;
      }
      form.clearErrors("customer.gameUid");
      if (result.data) {
        form.setValue("customer.customerName", result.data.customerName);
        form.setValue("customer.tiktokUsername", result.data.tiktokUsername ?? "");
        // Akun Discord order diisi dari default pelanggan; admin boleh menggantinya.
        form.setValue("discordUserId", result.data.discordId ?? "");
        form.setValue("discordUsername", result.data.discordUsername ?? "");
        form.setValue("setDiscordAsDefault", true);
        setCustomer({ status: "found", name: result.data.customerName });
      } else {
        if (customer.status === "found") {
          form.setValue("customer.customerName", "");
          form.setValue("customer.tiktokUsername", "");
          form.setValue("discordUserId", "");
          form.setValue("discordUsername", "");
        }
        setCustomer({ status: "new" });
      }
    });
  };

  const addAccount = () => {
    const key = String(nextKey.current++);
    accounts.append({ key, accountLabel: `Akun ${accounts.fields.length + 1}`, gameUid: "", gameServer: "" });
  };

  const removeAccount = (index: number) => {
    const key = watchedAccounts?.[index]?.key;
    const itemIndexes = (watchedItems ?? []).flatMap((item, i) => (item.accountKey === key ? [i] : []));
    items.remove(itemIndexes);
    accounts.remove(index);
  };

  const onProductChange = (index: number, productId: string) => {
    const product = productById.get(Number(productId));
    if (!product) return;
    const qty = Number(form.getValues(`items.${index}.qty`));
    if (product.serviceType === "package") form.setValue(`items.${index}.qty`, "1");
    else if (!Number.isFinite(qty) || qty < product.minQty) form.setValue(`items.${index}.qty`, String(product.minQty));
    if (!product.isManualPrice) form.setValue(`items.${index}.unitPrice`, "");
  };

  const onSubmit = form.handleSubmit(async () => {
    const result = await createOrderAction(form.getValues());
    if (handleActionResult(form, result) && result.ok && result.data) {
      router.push(`/admin/orders/${result.data.orderId}`);
    }
  });

  const itemsError = errors.items?.root?.message ?? errors.items?.message;
  const accountsError = errors.accounts?.root?.message ?? errors.accounts?.message;

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        {/* Pelanggan */}
        <Card>
          <CardHeader>
            <CardTitle>Pelanggan</CardTitle>
            <CardDescription>
              Pelanggan dikenali dari UID game utamanya, yang juga dipakai untuk cek pesanan. Akun Discord disimpan per order dan terisi dari akun utama pelanggan; ganti bila pelanggan memakai akun lain.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <FormField label="UID game utama" htmlFor="gameUid" error={errors.customer?.gameUid?.message}>
              <div className="flex gap-2">
                <Input
                  id="gameUid"
                  inputMode="numeric"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={GAME_UID_INPUT_MAX}
                  placeholder="800123456"
                  aria-invalid={!!errors.customer?.gameUid}
                  {...form.register("customer.gameUid", {
                    onChange: () => customer.status !== "unknown" && setCustomer({ status: "unknown" }),
                    onBlur: lookupCustomer,
                  })}
                />
                <Button type="button" variant="outline" size="icon" onClick={lookupCustomer} disabled={lookupPending} aria-label="Cari pelanggan">
                  <SearchIcon />
                </Button>
              </div>
            </FormField>
            <div className="flex items-end">
              {customer.status === "found" ? (
                <p className="flex items-center gap-2 rounded-control bg-status-success-bg px-3 py-2 text-sm text-status-success-fg">
                  <UserCheckIcon className="size-4" /> Pelanggan terdaftar: <b>{customer.name}</b>
                </p>
              ) : customer.status === "new" ? (
                <p className="flex items-center gap-2 rounded-control bg-status-info-bg px-3 py-2 text-sm text-status-info-fg">
                  <UserPlusIcon className="size-4" /> Pelanggan baru
                </p>
              ) : (
                <p className="py-2 text-sm text-muted-foreground">{lookupPending ? "Mencari..." : "Isi UID game lalu cari."}</p>
              )}
            </div>
            {customer.status !== "found" ? (
              <FormField label="Nama pelanggan" htmlFor="customerName" error={errors.customer?.customerName?.message} className="md:col-span-2">
                <Input id="customerName" maxLength={100} aria-invalid={!!errors.customer?.customerName} {...form.register("customer.customerName")} />
              </FormField>
            ) : null}
            <FormField
              label="Username TikTok (opsional)"
              htmlFor="tiktokUsername"
              error={errors.customer?.tiktokUsername?.message}
              hint={customer.status === "found" ? "Mengubah isian ini memperbarui data pelanggan." : "Tanpa @, mis. budi.hsr"}
              className="md:col-span-2"
            >
              <Input
                id="tiktokUsername"
                maxLength={60}
                autoComplete="off"
                placeholder="budi.hsr"
                aria-invalid={!!errors.customer?.tiktokUsername}
                {...form.register("customer.tiktokUsername")}
              />
            </FormField>

            {/* Akun Discord order: bisa berbeda dari order sebelumnya */}
            <FormField
              label="Discord User ID (opsional)"
              htmlFor="discordUserId"
              error={errors.discordUserId?.message}
              hint="17–20 digit. Wajib sebelum tiket bisa dibuat."
            >
              <Input
                id="discordUserId"
                inputMode="numeric"
                maxLength={20}
                aria-invalid={!!errors.discordUserId}
                {...form.register("discordUserId")}
              />
            </FormField>
            <FormField label="Username Discord (opsional)" htmlFor="discordUsername" error={errors.discordUsername?.message}>
              <Input id="discordUsername" maxLength={50} {...form.register("discordUsername")} />
            </FormField>
            {customer.status === "found" ? (
              <label className="flex items-center gap-2 text-sm md:col-span-2">
                <Checkbox {...form.register("setDiscordAsDefault")} />
                Jadikan akun Discord utama pelanggan
              </label>
            ) : null}
          </CardContent>
        </Card>

        {/* Game & akun */}
        <Card>
          <CardHeader className="flex-row flex-wrap items-end justify-between gap-3">
            <div>
              <CardTitle>Akun game</CardTitle>
              <CardDescription>Satu order bisa untuk beberapa akun milik pelanggan yang sama. Kredensial login tidak dicatat di sini.</CardDescription>
            </div>
            <FormField label="Game" htmlFor="gameId" error={errors.gameId?.message}>
              <NativeSelect
                id="gameId"
                className="w-auto min-w-48"
                {...form.register("gameId", {
                  onChange: () => form.setValue("items", (form.getValues("items") ?? []).map((i) => emptyItem(i.accountKey))),
                })}
              >
                {games.map((game) => (
                  <option key={game.gameId} value={game.gameId}>
                    {game.gameName}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <datalist id="game-servers">
              {GAME_SERVERS.map((server) => (
                <option key={server} value={server} />
              ))}
            </datalist>
            {accounts.fields.map((field, index) => (
              <div key={field.id} className="grid items-start gap-3 rounded-control border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <FormField label="Label akun" htmlFor={`acc-label-${index}`} error={errors.accounts?.[index]?.accountLabel?.message}>
                  <Input id={`acc-label-${index}`} maxLength={50} {...form.register(`accounts.${index}.accountLabel`)} />
                </FormField>
                <FormField label="UID (opsional)" htmlFor={`acc-uid-${index}`} error={errors.accounts?.[index]?.gameUid?.message}>
                  <Input id={`acc-uid-${index}`} inputMode="numeric" maxLength={20} {...form.register(`accounts.${index}.gameUid`)} />
                </FormField>
                <FormField label="Server (opsional)" htmlFor={`acc-server-${index}`} error={errors.accounts?.[index]?.gameServer?.message}>
                  <Input id={`acc-server-${index}`} list="game-servers" maxLength={20} {...form.register(`accounts.${index}.gameServer`)} />
                </FormField>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 text-destructive"
                  disabled={accounts.fields.length <= 1}
                  onClick={() => removeAccount(index)}
                  aria-label="Hapus akun"
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
            {accountsError ? <p className="text-[13px] text-destructive">{accountsError}</p> : null}
            <div>
              <Button type="button" variant="outline-primary" size="sm" onClick={addAccount}>
                <PlusIcon /> Tambah akun
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Item */}
        <Card>
          <CardHeader>
            <CardTitle>Item</CardTitle>
            <CardDescription>Nama dan harga produk disalin saat order dibuat. Paket otomatis dipecah sesuai isinya.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {products.length === 0 ? (
              <p className="text-sm text-muted-foreground">Belum ada produk aktif untuk game ini.</p>
            ) : null}
            {items.fields.map((field, index) => {
              const item = watchedItems?.[index];
              const product = productById.get(Number(item?.productId));
              const rowErrors = errors.items?.[index];
              return (
                <div key={field.id} className="grid items-start gap-3 rounded-control border border-border p-3 md:grid-cols-12">
                  <FormField label="Akun" htmlFor={`item-acc-${index}`} error={rowErrors?.accountKey?.message} className="md:col-span-3">
                    <NativeSelect id={`item-acc-${index}`} {...form.register(`items.${index}.accountKey`)}>
                      {(watchedAccounts ?? []).map((account) => (
                        <option key={account.key} value={account.key}>
                          {account.accountLabel || "(tanpa label)"}
                        </option>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField
                    label="Produk"
                    htmlFor={`item-product-${index}`}
                    error={rowErrors?.productId?.message}
                    hint={product ? `Min. ${product.minQty} ${unitLabel(product.unit)}${product.patch ? ` · patch ${product.patch}` : ""}` : undefined}
                    className="md:col-span-5"
                  >
                    <ProductPicker
                      id={`item-product-${index}`}
                      products={products}
                      value={String(item?.productId ?? "")}
                      invalid={!!rowErrors?.productId}
                      onChange={(selected) => {
                        form.setValue(`items.${index}.productId`, String(selected.productId), { shouldDirty: true, shouldValidate: true });
                        onProductChange(index, String(selected.productId));
                      }}
                    />
                  </FormField>
                  <FormField
                    label={product ? `Qty (${unitLabel(product.unit)})` : "Qty"}
                    htmlFor={`item-qty-${index}`}
                    error={rowErrors?.qty?.message}
                    className="md:col-span-2"
                  >
                    <Input
                      id={`item-qty-${index}`}
                      type="number"
                      min={product?.minQty ?? 1}
                      inputMode="numeric"
                      readOnly={product?.serviceType === "package"}
                      {...form.register(`items.${index}.qty`)}
                    />
                  </FormField>
                  <div className="flex items-start justify-end gap-1 md:col-span-2 md:pt-6">
                    <span className="py-2 text-sm font-semibold tabular-nums">
                      {subtotals[index] !== null && subtotals[index] !== undefined ? formatRupiah(subtotals[index]) : "-"}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      disabled={items.fields.length <= 1}
                      onClick={() => items.remove(index)}
                      aria-label="Hapus item"
                    >
                      <Trash2Icon />
                    </Button>
                  </div>
                  {product?.isManualPrice ? (
                    <FormField
                      label={`Harga per ${unitLabel(product.unit)} (Rp)`}
                      htmlFor={`item-price-${index}`}
                      error={rowErrors?.unitPrice?.message}
                      hint="Harga manual, angka tanpa titik ribuan."
                      className="md:col-span-4"
                    >
                      <Input id={`item-price-${index}`} inputMode="decimal" {...form.register(`items.${index}.unitPrice`)} />
                    </FormField>
                  ) : null}
                  {product && needsStartDate(product) ? (
                    <FormField
                      label="Tanggal mulai (opsional)"
                      htmlFor={`item-start-${index}`}
                      error={rowErrors?.startDate?.message}
                      hint={startDateHint(product)}
                      className="md:col-span-4"
                    >
                      <Input id={`item-start-${index}`} type="date" {...form.register(`items.${index}.startDate`)} />
                    </FormField>
                  ) : null}
                </div>
              );
            })}
            {itemsError ? <p className="text-[13px] text-destructive">{itemsError}</p> : null}
            <div>
              <Button
                type="button"
                variant="outline-primary"
                size="sm"
                onClick={() => items.append(emptyItem(watchedAccounts?.at(-1)?.key ?? "1"))}
              >
                <PlusIcon /> Tambah item
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Ringkasan */}
      <div className="flex flex-col gap-4 xl:sticky xl:top-20 xl:self-start">
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted-foreground">Perkiraan total</span>
              <span className="font-heading text-2xl font-extrabold tabular-nums">{formatRupiah(total)}</span>
            </div>
            <FormField label="Estimasi selesai (opsional)" htmlFor="estimatedCompletion" error={errors.estimatedCompletion?.message}>
              <Input id="estimatedCompletion" type="datetime-local" {...form.register("estimatedCompletion")} />
            </FormField>
            <FormField label="Catatan (opsional)" htmlFor="notes" error={errors.notes?.message}>
              <Textarea id="notes" rows={3} maxLength={2000} placeholder="Jangan tulis password/kredensial di sini." {...form.register("notes")} />
            </FormField>
            <Button type="submit" size="lg" disabled={isSubmitting || products.length === 0}>
              {isSubmitting ? "Menyimpan..." : "Simpan order"}
            </Button>
            <p className="text-[13px] text-muted-foreground">
              Order dibuat dengan status Menunggu bayar. Upload bukti pembayaran di halaman detail order.
            </p>
          </CardContent>
        </Card>
      </div>
      {Object.keys(errors).length > 0 && !isSubmitting ? (
        <span className="sr-only" role="alert">
          Periksa kembali isian yang ditandai.
        </span>
      ) : null}
    </form>
  );
}
