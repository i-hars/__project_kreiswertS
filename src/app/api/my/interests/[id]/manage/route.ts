import { api, readId } from "@/server/http";
import { moveInterestToManagement } from "@/server/dal/interests";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(request, "POST /api/my/interests/[id]/manage", async ({ viewer }) => {
    const id = await readId(params, "id");
    return moveInterestToManagement(viewer, id);
  });
}
