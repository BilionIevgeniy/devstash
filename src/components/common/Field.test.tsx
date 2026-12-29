import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Field } from "@/components/common/Field";

describe("Field", () => {
  it("points its label at the control, so a click on it focuses a plain input", async () => {
    const user = userEvent.setup();
    render(<Field label="Title">{(id) => <input id={id} />}</Field>);

    await user.click(screen.getByText("Title"));

    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("calls onLabelClick when the label is clicked", async () => {
    const onLabelClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Field label="Content" onLabelClick={onLabelClick}>
        {() => <div>An editor the label cannot reach</div>}
      </Field>,
    );

    await user.click(screen.getByText("Content"));

    expect(onLabelClick).toHaveBeenCalledOnce();
  });

  it("calls it for a label that sits beside an action too", async () => {
    const onLabelClick = vi.fn();
    const user = userEvent.setup();
    render(
      <Field
        label="Content"
        onLabelClick={onLabelClick}
        action={<button type="button">Generate</button>}
      >
        {() => <div />}
      </Field>,
    );

    await user.click(screen.getByText("Content"));
    expect(onLabelClick).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "Generate" }));
    expect(onLabelClick).toHaveBeenCalledOnce();
  });

  it("describes its control by its error, and drops both when it is gone", () => {
    const { rerender } = render(
      <Field label="URL" error="Enter a valid URL">
        {(id, errorProps) => <input id={id} {...errorProps} />}
      </Field>,
    );

    const input = screen.getByLabelText("URL");
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription("Enter a valid URL");

    rerender(
      <Field label="URL">
        {(id, errorProps) => <input id={id} {...errorProps} />}
      </Field>,
    );
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Enter a valid URL")).not.toBeInTheDocument();
  });

  it("describes its control by the hint, and by the error before it", () => {
    const { rerender } = render(
      <Field label="Tags" hint="Separate tags with commas">
        {(id, errorProps) => <input id={id} {...errorProps} />}
      </Field>,
    );
    const input = screen.getByLabelText("Tags");
    expect(input).toHaveAccessibleDescription("Separate tags with commas");
    expect(input).toBeValid();

    rerender(
      <Field
        label="Tags"
        hint="Separate tags with commas"
        error="Too many tags"
      >
        {(id, errorProps) => <input id={id} {...errorProps} />}
      </Field>,
    );
    expect(input).toHaveAccessibleDescription(
      "Too many tags Separate tags with commas",
    );
  });
});
