import { api, readId, readJson } from "@/server/http";
import { counterInterest } from "@/server/dal/interests";
import { interestCounter } from "@/server/validation/interests";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(request, "POST /api/my/interests/[id]/counter", async ({ viewer }) => {
    const id = await readId(params, "id");
    const { quantity } = await readJson(request, interestCounter);
    return counterInterest(viewer, id, quantity);
  });
}
