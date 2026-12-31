import { beforeEach, describe, expect, it } from "vitest";
import {
  seedTenants,
  type Tenants,
} from "../../../../test/integration/fixtures";
import { getCollectionIdsByName } from "@/features/collections/queries/import";
import { prisma } from "@/lib/postgres/prisma";

let t: Tenants;

beforeEach(async () => {
  t = await seedTenants();
});

describe("getCollectionIdsByName", () => {
  it("maps a name to the caller's oldest collection of that name", async () => {
    await prisma.collection.create({
      data: { userId: t.b.userId, name: "React Patterns" },
    });

    const ids = await getCollectionIdsByName(t.b.userId, ["React Patterns"]);

    expect(ids.get("React Patterns")).toBe(t.b.collections.main);
  });

  // A row from before names were stored in NFC: an export of it, imported
  // again, must find it.
  it("finds a name stored with its accent as a character of its own", async () => {
    const { id } = await prisma.collection.create({
      data: { userId: t.b.userId, name: "Cafe\u0301" },
    });

    const ids = await getCollectionIdsByName(t.b.userId, ["Caf\u00e9"]);

    expect(ids.get("Caf\u00e9")).toBe(id);
  });

  it("never maps to the other tenant's collection", async () => {
    await prisma.collection.deleteMany({
      where: { userId: t.a.userId, name: "React Patterns" },
    });
    expect(
      (await getCollectionIdsByName(t.b.userId, ["React Patterns"])).size,
    ).toBe(1);

    const ids = await getCollectionIdsByName(t.a.userId, ["React Patterns"]);

    expect(ids.size).toBe(0);
  });
});
