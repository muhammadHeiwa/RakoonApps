import "server-only";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

/**
 * File bukti pembayaran disimpan di PROOF_STORAGE_DIR (di luar public/), hanya bisa
 * dibaca lewat route /api/proofs/[paymentId] yang mengecek session admin.
 * proof_path di DB relatif terhadap folder ini, mis. "2026/12/KRD20261213001ANB9P-X7K2QD.webp".
 */
export function proofStorageRoot(): string {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.PROOF_STORAGE_DIR ?? "./storage/proofs");
}

/** Path absolut yang dijamin tetap di dalam folder penyimpanan (cegah path traversal). */
export function resolveProofPath(relativePath: string): string {
  const root = proofStorageRoot();
  const absolute = path.resolve(/* turbopackIgnore: true */ root, relativePath);
  if (!absolute.startsWith(root + path.sep)) throw new Error("Path bukti tidak valid.");
  return absolute;
}

/**
 * Konversi gambar ke WebP: putar sesuai EXIF, perkecil ke maks. 2000 px,
 * metadata (EXIF/GPS) dibuang. Melempar error bila bukan gambar valid.
 */
export async function convertProofToWebp(input: Buffer): Promise<Buffer> {
  return sharp(input, { limitInputPixels: 50_000_000, failOn: "error" })
    .rotate()
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
}

export async function writeProofFile(relativePath: string, data: Buffer): Promise<void> {
  const absolute = resolveProofPath(relativePath);
  await mkdir(path.dirname(absolute), { recursive: true });
  await writeFile(absolute, data, { flag: "wx" }); // jangan timpa file lain
}

export async function readProofFile(relativePath: string): Promise<Buffer | null> {
  try {
    return await readFile(resolveProofPath(relativePath));
  } catch {
    return null;
  }
}

export async function deleteProofFile(relativePath: string): Promise<void> {
  await unlink(resolveProofPath(relativePath)).catch(() => undefined);
}
