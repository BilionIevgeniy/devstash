import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import type { NextAuthConfig } from "next-auth";
import { SIGN_IN_PATH } from "@/features/auth/domain/auth-paths";

export default {
  providers: [GitHub, Credentials({ authorize: () => null })],
  // Without `error`, a failed flow ends on Auth.js's own page, a 500 with no way
  // back (domain/sign-in-error.ts has the texts).
  pages: { signIn: SIGN_IN_PATH, error: SIGN_IN_PATH },
} satisfies NextAuthConfig;
