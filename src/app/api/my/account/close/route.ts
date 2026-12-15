import { APIError } from "better-auth/api";
import { AccessError, requireAccount } from "@/server/access";
import { auth } from "@/server/auth";
import { closeMyAccount } from "@/server/dal/account";
import { api, readJson } from "@/server/http";
import { limitPasswordChecks } from "@/server/password-checks";
import { accountClosing } from "@/server/validation/account";

/** POST /api/my/account/close – close the own account for good; asks for the password again (a session alone is not enough). */
export function POST(request: Request) {
  return api(request, "POST /api/my/account/close", async ({ viewer }) => {
    const { userId } = requireAccount(viewer);
    const { password } = await readJson(request, accountClosing, 4 * 1024);
    limitPasswordChecks(userId);
    try {
      await auth.api.verifyPassword({ body: { password }, headers: request.headers });
    } catch (error) {
      if (error instanceof APIError && error.status === "BAD_REQUEST") throw new AccessError("FORBIDDEN", { reason: "WRONG_PASSWORD" });
      throw error;
    }
    return closeMyAccount(viewer);
  });
}
