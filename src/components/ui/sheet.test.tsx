import { describe, expect, it } from "vitest";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { render, screen } from "../../../test/intl";

describe("the X of a Sheet", () => {
  it("is named in the language of the page", () => {
    render(
      <Sheet open>
        <SheetContent>
          <SheetTitle>Sammlungen</SheetTitle>
          <SheetDescription>Deine Sammlungen.</SheetDescription>
        </SheetContent>
      </Sheet>,
      { locale: "de" },
    );
    expect(screen.getByRole("button", { name: "Schließen" })).toBeVisible();
  });
});
