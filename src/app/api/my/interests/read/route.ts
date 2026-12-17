import { api } from "@/server/http";
import { markInterestsRead } from "@/server/dal/interests";

export function POST(request: Request) {
  return api(request, "POST /api/my/interests/read", async ({ viewer }) => markInterestsRead(viewer));
}