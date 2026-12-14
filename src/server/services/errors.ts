/** Error yang pesannya aman ditampilkan ke admin. */
export class ServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ServiceError";
  }
}

type MysqlLikeError = { errno?: number; code?: string; cause?: unknown };

function findMysqlError(err: unknown): MysqlLikeError | null {
  let current: unknown = err;
  for (let i = 0; i < 5 && current && typeof current === "object"; i++) {
    const e = current as MysqlLikeError;
    if (typeof e.errno === "number") return e;
    current = e.cause;
  }
  return null;
}

/** Kode error MySQL/MariaDB yang sering muncul di master data. */
export function mysqlErrno(err: unknown): number | null {
  return findMysqlError(err)?.errno ?? null;
}

export const ER_DUP_ENTRY = 1062;
export const ER_ROW_IS_REFERENCED = 1451;
export const ER_NO_REFERENCED_ROW = 1452;
export const ER_CHECK_CONSTRAINT = 3819; // MySQL 8
export const ER_CONSTRAINT_FAILED = 4025; // MariaDB

/** Ubah error DB yang dikenal menjadi ServiceError dengan pesan yang jelas. */
export function toServiceError(err: unknown, messages: { duplicate?: string; referenced?: string } = {}): Error {
  if (err instanceof ServiceError) return err;
  switch (mysqlErrno(err)) {
    case ER_DUP_ENTRY:
      return new ServiceError(messages.duplicate ?? "Data yang sama sudah ada.");
    case ER_ROW_IS_REFERENCED:
      return new ServiceError(messages.referenced ?? "Data masih dipakai data lain, nonaktifkan saja.");
    case ER_NO_REFERENCED_ROW:
      return new ServiceError("Data rujukan tidak ditemukan.");
    case ER_CHECK_CONSTRAINT:
    case ER_CONSTRAINT_FAILED:
      return new ServiceError("Data tidak memenuhi aturan database.");
    default:
      return err instanceof Error ? err : new Error(String(err));
  }
}
