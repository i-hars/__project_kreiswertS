import { api } from "@/server/http";
import { exportMyData } from "@/server/dal/account";

/** GET /api/my/account/export – everything stored about the own account and site as a JSON file (GDPR articles 15, 20). */
export function GET(request: Request) {
  return api(request, "GET /api/my/account/export", async ({ viewer }) =>
    new Response(JSON.stringify(await exportMyData(viewer), null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="kreiswerts-export.json"',
        "Cache-Control": "private, no-store",
      },
    }),
  );
}
