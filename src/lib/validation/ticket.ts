import { z } from "zod";

/** Batas 2000 karakter Discord, dikurangi ruang untuk mention pelanggan. */
export const TICKET_MESSAGE_MAX = 1900;

const messageText = z
  .string()
  .trim()
  .max(TICKET_MESSAGE_MAX, `Pesan maksimal ${TICKET_MESSAGE_MAX} karakter.`);

/** Pesan tulisan admin. Jangan dipakai untuk kredensial (lihat CLAUDE.md). */
export const ticketMessageSchema = z.object({
  message: messageText.min(1, "Pesan wajib diisi."),
  mention: z.boolean().default(true),
});

/** Buat tiket: pesan pembuka opsional. */
export const openTicketSchema = z.object({
  message: messageText.default(""),
  mention: z.boolean().default(true),
});

export const broadcastSchema = ticketMessageSchema.extend({
  orderAccountIds: z.array(z.number().int().positive()).min(1, "Pilih minimal satu tiket.").max(20),
});

export type TicketMessageInput = z.input<typeof ticketMessageSchema>;
export type OpenTicketInput = z.input<typeof openTicketSchema>;
export type BroadcastInput = z.input<typeof broadcastSchema>;
