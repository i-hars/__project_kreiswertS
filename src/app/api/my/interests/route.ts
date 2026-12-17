import { api, readJson } from "@/server/http";
import { createInterest, listInterests } from "@/server/dal/interests";
import { interestInput } from "@/server/validation/interests";

export function GET(request: Request) {
  return api(request, "GET /api/my/interests", async ({ viewer }) => ({ interests: await listInterests(viewer) }));
}

export function POST(request: Request) {
  return api(request, "POST /api/my/interests", async ({ viewer }) => createInterest(viewer, await readJson(request, interestInput)));
}