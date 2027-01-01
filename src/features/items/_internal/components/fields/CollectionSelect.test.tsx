import { describe, expect, it, vi } from "vitest";

vi.mock(
  "@/features/items/_internal/components/fetch/fetch-collection-options",
  () => ({ fetchCollectionOptions: () => new Promise(() => undefined) }),
);

import { CollectionSelect } from "@/features/items/_internal/components/fields/CollectionSelect";
import { render, screen } from "../../../../../../test/intl";

describe("CollectionSelect", () => {
  // The label names the button and takes the place of its text.
  it("tells a screen reader what is chosen, beside its name", () => {
    render(
      <CollectionSelect
        value={["c-1"]}
        onChange={vi.fn()}
        linked={[{ id: "c-1", name: "React patterns" }]}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Collections" }),
    ).toHaveAccessibleDescription("React patterns");
  });
});
