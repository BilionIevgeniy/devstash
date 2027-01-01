import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LanguageSelect } from "@/features/editor/components/LanguageSelect";
import { render, screen } from "../../../../test/intl";

describe("LanguageSelect in German", () => {
  it("names its list and finds an option by the name it shows", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<LanguageSelect value="python" onChange={onChange} />, {
      locale: "de",
    });
    await user.click(screen.getByRole("combobox"));
    expect(screen.getByRole("listbox", { name: "Sprachen" })).toBeVisible();

    await user.type(
      screen.getByRole("combobox", { name: "Sprachen durchsuchen" }),
      "Nur",
    );
    await user.click(screen.getByRole("option", { name: "Nur Text" }));
    expect(onChange).toHaveBeenCalledWith("");
  });
});
