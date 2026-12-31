import { describe, expect, it } from "vitest";
import {
  collectionChoices,
  collectionSummary,
} from "@/features/items/domain/item-collections";

const react = { id: "col-1", name: "React" };
const python = { id: "col-2", name: "Python" };
const go = { id: "col-3", name: "Go" };

describe("collectionChoices", () => {
  it("keeps a linked collection the options do not have, so it can be unticked", () => {
    expect(collectionChoices([react], [python])).toEqual([python, react]);
  });

  it("lists a collection in both only once, under its current name", () => {
    const renamed = { ...react, name: "React Patterns" };

    expect(collectionChoices([react], [renamed])).toEqual([renamed]);
  });

  it("names the linked collections before the options arrive", () => {
    expect(collectionChoices([react], [])).toEqual([react]);
  });

  it("orders the names as a person reads them, equal ones by id", () => {
    const named = (id: string, name: string) => ({ id, name });
    const choices = collectionChoices(
      [named("5", "Zebra"), named("2", "Notes")],
      [
        named("4", "banana"),
        named("1", "Notes"),
        named("3", "Äpfel"),
        named("6", "apple"),
      ],
    );

    expect(choices.map(({ id }) => id)).toEqual(["3", "6", "4", "1", "2", "5"]);
  });
});

describe("collectionSummary", () => {
  const choices = [go, python, react];

  it("asks for a choice when nothing is selected", () => {
    expect(collectionSummary(choices, [])).toEqual({ kind: "none" });
  });

  it("names a short selection", () => {
    expect(collectionSummary(choices, ["col-1", "col-3"])).toEqual({
      kind: "names",
      names: "Go, React",
    });
  });

  it("counts a longer selection", () => {
    expect(collectionSummary(choices, ["col-1", "col-2", "col-3"])).toEqual({
      kind: "count",
      count: 3,
    });
  });
});
