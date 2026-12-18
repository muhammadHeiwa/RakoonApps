/**
 * Link kontak & komunitas di halaman publik (footer; kontak admin juga dipakai tombol pesan di simulasi).
 * Ubah di sini saja bila akun/undangan berganti.
 */
export type SiteLink = { label: string; handle: string; href: string };

/** Contact person: akun Discord admin/owner. */
export const ADMIN_CONTACT: SiteLink = {
  label: "Chat admin di Discord",
  handle: "Admin RakoonApps",
  href: "https://discord.com/users/432349426569183242",
};

/** Komunitas & media sosial. */
export const COMMUNITY_LINKS = {
  discord: { label: "Server Discord", handle: "Gabung komunitas", href: "https://discord.gg/wC6erYmKc" },
  tiktok: { label: "TikTok", handle: "@kiraa_da", href: "https://www.tiktok.com/@kiraa_da" },
  youtube: { label: "YouTube", handle: "@kiirada", href: "https://www.youtube.com/@kiirada" },
} satisfies Record<string, SiteLink>;
