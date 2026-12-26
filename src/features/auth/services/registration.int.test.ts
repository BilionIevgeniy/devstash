import { beforeEach, describe, expect, it, vi } from "vitest";

import { seedTenants } from "../../../../test/integration/fixtures";
import { registerSchema } from "@/features/auth/schemas";
import { registerAccount } from "@/features/auth/services/registration";
import { prisma } from "@/lib/postgres/prisma";

beforeEach(async () => {
  await seedTenants();
});

// Only an insert can fail, and only a new address has one, so a name the
// schema lets through must never make it throw: the 500 would name the
// addresses with an account. U+0000 is refused by the schema (route.test.ts).
describe("registerAccount with an unusual name", () => {
  it.each([
    ["half a surrogate pair", "a\ud800b"],
    ["control characters", "a\u0001\u001fb"],
  ])("stores %s", async (_what, name) => {
    const input = registerSchema.parse({
      name,
      email: "new@devstash.test",
      password: "a long password",
      confirmPassword: "a long password",
    });

    await registerAccount(input, "https://devstash.test", null, "en", vi.fn());

    await expect(
      prisma.user.count({ where: { email: "new@devstash.test" } }),
    ).resolves.toBe(1);
  });
});
