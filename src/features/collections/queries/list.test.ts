import { beforeEach, describe, expect, it, vi } from "vitest";

const { count, findFirst, findMany, findTypes } = vi.hoisted(() => ({
  count: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  findTypes: vi.fn(),
}));
vi.mock("@/lib/postgres/prisma", () => ({
  prisma: {
    collection: { count, findFirst, findMany },
    itemType: { findMany: findTypes },
  },
}));

import {
  getCollectionById,
  getCollectionOptions,
  getUserCollections,
} from "@/features/collections/queries/list";

describe("getCollectionOptions", () => {
  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([]);
  });

  it("reads only the caller's collections", async () => {
    await getCollectionOptions("user-1");

    expect(findMany.mock.calls[0][0].where).toEqual({ userId: "user-1" });
  });

  // The item forms read this as ItemCollectionRef (ADR 0008), and the route
  // sends it as it is, so an added column would reach the browser.
  it("selects only the id and name", async () => {
    await getCollectionOptions("user-1");

    expect(findMany.mock.calls[0][0].select).toEqual({ id: true, name: true });
  });

  it("orders the names as a person reads them", async () => {
    const named = (name: string) => ({ id: name, name });
    findMany.mockResolvedValue(["Zebra", "apple", "Äpfel"].map(named));

    const options = await getCollectionOptions("user-1");
    expect(options.map(({ name }) => name)).toEqual([
      "Äpfel",
      "apple",
      "Zebra",
    ]);
  });
});

describe("getUserCollections", () => {
  beforeEach(() => {
    count.mockReset().mockResolvedValue(50);
    findMany.mockReset().mockResolvedValue([]);
    findTypes.mockReset().mockResolvedValue([]);
  });

  it("counts and reads only the caller's collections", async () => {
    await getUserCollections("user-1", 1);

    expect(count.mock.calls[0][0].where).toEqual({ userId: "user-1" });
    expect(findMany.mock.calls[0][0].where).toEqual({ userId: "user-1" });
  });

  it("reads only the rows of the page, in an order with no ties", async () => {
    const result = await getUserCollections("user-1", 2);

    const { skip, take, orderBy } = findMany.mock.calls[0][0];
    expect({ skip, take }).toEqual({ skip: 21, take: 21 });
    expect(orderBy).toEqual([{ updatedAt: "desc" }, { id: "desc" }]);
    expect(result).toMatchObject({ totalCount: 50, page: 2, totalPages: 3 });
  });
});

describe("getCollectionById", () => {
  beforeEach(() => {
    findFirst.mockReset().mockResolvedValue(null);
  });

  it("only looks up collections that belong to the caller", async () => {
    await getCollectionById("user-1", "col-1");

    expect(findFirst.mock.calls[0][0].where).toEqual({
      id: "col-1",
      userId: "user-1",
    });
  });

  it("returns null when the collection is missing or someone else's", async () => {
    await expect(getCollectionById("user-1", "col-1")).resolves.toBeNull();
  });
});
