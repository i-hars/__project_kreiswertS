import { requireAccount } from "@/server/access";
import { limitExports } from "@/server/attempt-limits";
import { exportMyData } from "@/server/dal/account";
import { api } from "@/server/http";

/** GET /api/my/account/export – everything stored about the own account and site as a JSON file (GDPR articles 15, 20). */
export function GET(request: Request) {
  return api(request, "GET /api/my/account/export", async ({ viewer }) => {
    limitExports(requireAccount(viewer).userId);
    return new Response(JSON.stringify(await exportMyData(viewer), null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="kreiswerts-export.json"',
        "Cache-Control": "private, no-store",
      },
    });
  });
}
