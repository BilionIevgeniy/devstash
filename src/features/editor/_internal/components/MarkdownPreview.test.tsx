import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { render, screen } from "../../../../../test/intl";
import { MarkdownPreview } from "@/features/editor/_internal/components/MarkdownPreview";

describe("MarkdownPreview", () => {
  it("shows the alt text of an image instead of loading it (ADR 0036)", () => {
    const { container } = render(
      <MarkdownPreview value="![Release diagram](https://docs.example.com/flow.png)" />,
    );

    expect(screen.getByText("Release diagram")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("names the boxes of a task list, and lets the keyboard reach long code", () => {
    const { container } = render(
      <MarkdownPreview value={"- [x] Ship\n- [ ] Rest\n\n```\ncode\n```"} />,
    );

    expect(screen.getByRole("checkbox", { name: "Done" })).toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Not done" }),
    ).not.toBeChecked();
    expect(container.querySelector("pre")).toHaveAttribute("tabindex", "0");
  });

  it("keeps links, opened in a new tab without the opener", () => {
    render(<MarkdownPreview value="[Docs](https://docs.example.com)" />);

    const link = screen.getByRole("link", { name: "Docs" });
    expect(link).toHaveAttribute("href", "https://docs.example.com");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("names footnotes in the language of the page and keeps them in it", () => {
    render(
      <>
        <MarkdownPreview value={"See[^a]\n\n[^a]: The source"} />
        <MarkdownPreview value={"Also[^a]\n\n[^a]: Another source"} />
      </>,
      { locale: "de" },
    );

    expect(screen.getAllByRole("heading", { name: "Fußnoten" })).toHaveLength(
      2,
    );
    const [to] = screen.getAllByRole("link", { name: "1" });
    const [back] = screen.getAllByRole("link", { name: "Zurück zu Stelle 1" });
    for (const [link, target] of [
      [to, "The source"],
      [back, "1"],
    ] as const) {
      expect(link).not.toHaveAttribute("target");
      const id = link.getAttribute("href")?.slice(1) ?? "";
      const found = document.querySelectorAll(`[id="${id}"]`);
      expect(found).toHaveLength(1);
      expect(found[0]).toHaveTextContent(target);
    }
  });

  // A hash in the address is a history entry the router does not know: the item
  // drawer closes with Back, which would only take the hash away.
  it("follows a footnote without touching the history", async () => {
    const user = userEvent.setup();
    render(
      <MarkdownPreview value={"One[^ä] and two[^ä]\n\n[^ä]: The source"} />,
    );
    const entries = window.history.length;

    await user.click(screen.getAllByRole("link", { name: "1" })[0]);
    expect(screen.getByText(/The source/).closest("li")).toHaveFocus();

    // Each way back has its own name.
    await user.click(
      screen.getByRole("link", { name: "Back to reference 1-2" }),
    );
    expect(screen.getAllByRole("link", { name: "1" })[1]).toHaveFocus();
    expect(
      screen.getByRole("link", { name: "Back to reference 1" }),
    ).toBeVisible();
    expect(window.location.hash).toBe("");
    expect(window.history.length).toBe(entries);
  });
});
