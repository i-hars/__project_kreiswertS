import { api, readId } from "@/server/http";
import { removeInterest } from "@/server/dal/interests";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return api(request, "POST /api/my/interests/[id]/remove", async ({ viewer }) => {
    const id = await readId(params, "id");
    return removeInterest(viewer, id);
  });
}
