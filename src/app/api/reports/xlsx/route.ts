import { reportFileName } from "@/lib/report";
import { reportFilterSchema } from "@/lib/validation/report";
import { getCurrentAdmin } from "@/server/auth/session";
import { buildReportWorkbook } from "@/server/reports/workbook";
import { getReportData } from "@/server/services/report";

/**
 * Unduhan laporan Excel, khusus owner. /api tidak dilindungi proxy.ts, jadi session
 * dan role dicek di sini. Query: ?from=yyyy-MM-dd&to=yyyy-MM-dd&status=paid&status=...
 */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return new Response("Unauthorized", { status: 401 });
  if (admin.role !== "owner") return new Response("Laporan hanya untuk owner.", { status: 403 });

  const params = new URL(request.url).searchParams;
  const parsed = reportFilterSchema.safeParse({
    from: params.get("from") ?? "",
    to: params.get("to") ?? "",
    statuses: params.getAll("status"),
  });
  if (!parsed.success) {
    return new Response(parsed.error.issues[0]?.message ?? "Filter laporan tidak valid.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const file = await buildReportWorkbook(await getReportData(parsed.data));
  return new Response(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Length": String(file.length),
      "Content-Disposition": `attachment; filename="${reportFileName(parsed.data.from, parsed.data.to)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
