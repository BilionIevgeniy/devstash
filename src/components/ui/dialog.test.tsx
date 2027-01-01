import { describe, expect, it } from "vitest";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { render, screen } from "../../../test/intl";

describe("the X of a Dialog", () => {
  it("is named in the language of the page", () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Sammlungen</DialogTitle>
          <DialogDescription>Deine Sammlungen.</DialogDescription>
        </DialogContent>
      </Dialog>,
      { locale: "de" },
    );
    expect(screen.getByRole("button", { name: "Schließen" })).toBeVisible();
  });
});
