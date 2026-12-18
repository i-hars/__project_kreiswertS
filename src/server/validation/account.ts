// Station 3 – closing the own account (POST /api/my/account/close).
import { z } from "zod";

/** `confirm` is the checkbox of the form: a request without it is not a decision. */
export const accountClosing = z.strictObject({ password: z.string().min(1).max(128), confirm: z.literal(true) });
