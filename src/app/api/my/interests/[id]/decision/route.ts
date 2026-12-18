import { api, readId, readJson } from "@/server/http";
import { decideInterest } from "@/server/dal/interests";
import { interestDecision } from "@/server/validation/interests";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(request, "POST /api/my/interests/[id]/decision", async ({ viewer }) => {
    const id = await readId(params, "id");
    const { decision } = await readJson(request, interestDecision);
    return decideInterest(viewer, id, decision);
  });
}