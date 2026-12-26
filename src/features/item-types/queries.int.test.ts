import { beforeAll, describe, expect, it } from "vitest";
import {
  seedTenants,
  systemTypeId,
  type Tenants,
} from "../../../test/integration/fixtures";
import {
  getItemTypeBySlug,
  getItemTypesById,
  getSidebarItemTypes,
} from "@/features/item-types/queries";
import { prisma } from "@/lib/postgres/prisma";

let t: Tenants;
let customTypeOfB: string;

// A custom type of B, inserted directly: the lookups never hand it to A.
beforeAll(async () => {
  t = await seedTenants();
  const custom = await prisma.itemType.create({
    data: {
      name: "Recipes",
      slug: "recipes",
      userId: t.b.userId,
      isSystem: false,
    },
  });
  customTypeOfB = custom.id;
});

describe("getItemTypesById", () => {
  it("reads system types and the caller's own, never another user's", async () => {
    const snippet = await systemTypeId("snippet");
    const own = await getItemTypesById(t.b.userId, [snippet, customTypeOfB]);
    expect([...own.keys()].sort()).toEqual([snippet, customTypeOfB].sort());
    const other = await getItemTypesById(t.a.userId, [snippet, customTypeOfB]);
    expect([...other.keys()]).toEqual([snippet]);
  });
});

describe("getItemTypeBySlug", () => {
  it("finds a system type by its slug for any user", async () => {
    const snippet = await systemTypeId("snippet");
    await expect(
      getItemTypeBySlug(t.a.userId, "snippets"),
    ).resolves.toMatchObject({ id: snippet });
  });

  it("finds the caller's own type, never another user's of the same slug", async () => {
    await expect(
      getItemTypeBySlug(t.b.userId, "recipes"),
    ).resolves.toMatchObject({ id: customTypeOfB });
    await expect(getItemTypeBySlug(t.a.userId, "recipes")).resolves.toBeNull();
  });

  it("finds nothing for a slug Postgres cannot hold", async () => {
    await expect(getItemTypeBySlug(t.a.userId, "\u0000")).resolves.toBeNull();
  });
});

describe("getSidebarItemTypes", () => {
  it("counts only the caller's items of each type", async () => {
    const counts = (rows: { name: string; itemCount: number }[]) =>
      Object.fromEntries(rows.map((row) => [row.name, row.itemCount]));
    const a = counts(await getSidebarItemTypes(t.a.userId));
    const b = counts(await getSidebarItemTypes(t.b.userId));
    expect(a).toMatchObject({ snippet: 1, note: 1, link: 1, file: 0 });
    expect(b).toMatchObject({ snippet: 1, note: 1, link: 1, file: 1 });
  });
});
