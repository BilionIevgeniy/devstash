import { z } from "zod";
import { isAccountSwitchReason } from "@/features/auth/domain/account-switch";
import { safeCallbackPath } from "@/features/auth/domain/callback-url";
import {
  MAX_PASSWORD_BYTES,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  passwordByteLength,
} from "@/features/auth/domain/password-reset";
import { EMAIL_MAX, NAME_MAX } from "@/features/auth/domain/registration";
import { storedText, unstoredText } from "@/lib/stored-text";

// `z.email` leaves no room for U+0000.
export const emailSchema = unstoredText()
  .trim()
  .toLowerCase()
  .max(EMAIL_MAX, "invalidEmail")
  .pipe(z.email("invalidEmail"));

// A new password is bounded in bytes, which is what bcrypt reads. The issue is
// a too_big one, so firstIssue fills the `{max}` of its message.
const newPasswordSchema = unstoredText()
  .min(MIN_PASSWORD_LENGTH, "passwordTooShort")
  .superRefine((password, ctx) => {
    if (passwordByteLength(password) <= MAX_PASSWORD_BYTES) return;
    ctx.addIssue({
      code: "too_big",
      origin: "string",
      maximum: MAX_PASSWORD_BYTES,
      inclusive: true,
      input: password,
      message: "passwordTooManyBytes",
    });
  });

export const credentialsSchema = z.object({
  email: emailSchema,
  password: unstoredText().min(1).max(MAX_PASSWORD_LENGTH),
});

export const signInSchema = z.object({
  email: emailSchema,
  password: unstoredText().min(1, "passwordRequired"),
});

// Never fails: a bad value becomes the default path, not a sign-in error.
export const callbackPathSchema = z.unknown().transform(safeCallbackPath);

// The `reason` of the account-switch page. Never fails: an unknown value shows
// the page's general text.
export const accountSwitchReasonSchema = z
  .unknown()
  .transform((value) => (isAccountSwitchReason(value) ? value : null));

export const registerSchema = z
  .object({
    name: storedText()
      .trim()
      .min(1, "nameRequired")
      .max(NAME_MAX, "profileNameTooLong"),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: unstoredText(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "passwordsDoNotMatch",
    path: ["confirmPassword"],
  });

export const confirmEmailSchema = z.object({
  email: emailSchema,
  token: unstoredText().min(1),
  password: unstoredText()
    .min(1, "passwordRequired")
    .max(MAX_PASSWORD_LENGTH, "passwordTooLong"),
});

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    token: unstoredText().min(1),
    password: newPasswordSchema,
    confirmPassword: unstoredText(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "passwordsDoNotMatch",
    path: ["confirmPassword"],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: unstoredText().min(1, "currentPasswordRequired"),
    newPassword: newPasswordSchema,
    confirmPassword: unstoredText(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "passwordsDoNotMatch",
    path: ["confirmPassword"],
  });

// The query string of the emailed links.
export const emailLinkParamsSchema = z.object({
  token: unstoredText().min(1),
  email: emailSchema,
});
