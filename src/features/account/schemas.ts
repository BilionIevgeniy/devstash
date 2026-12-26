import { z } from "zod";

import { MAX_PASSWORD_LENGTH } from "@/features/auth/domain/password-reset";
import { unstoredText } from "@/lib/stored-text";

// The longest token a link can carry; ours are far shorter.
const DELETION_TOKEN_MAX = 200;

// No password for an account that has none: it proves itself with the token of
// the emailed deletion link instead.
export const deleteAccountSchema = z.object({
  password: unstoredText()
    .max(MAX_PASSWORD_LENGTH, "passwordTooLong")
    .optional(),
  token: unstoredText().min(1).max(DELETION_TOKEN_MAX).optional(),
});
