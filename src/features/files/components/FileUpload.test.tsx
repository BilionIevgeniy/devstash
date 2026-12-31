import { fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FakeXhr, installFakeXhr } from "../../../../test/fake-xhr";
import { act, render, screen } from "../../../../test/intl";

const requestUpload = vi.hoisted(() => vi.fn());
vi.mock("@/features/files/actions/upload", () => ({ requestUpload }));

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { FileUpload } from "@/features/files/components/FileUpload";
import { ok } from "@/lib/errors/action-result";

const FILE = new File(["hello"], "notes.md");

// Inside the real dialog: its FocusScope takes a lost focus itself.
function setup() {
  render(
    <Dialog open>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>New File</DialogTitle>
        <input aria-label="Title" />
        <FileUpload kind="file" onChange={vi.fn()} />
      </DialogContent>
    </Dialog>,
  );
  return { status: screen.getByRole("status") };
}

const zone = () => screen.getByRole("button", { name: /^Upload a file/ });
const button = (name: string) => screen.getByRole("button", { name });

// As with the browser's own picker: it takes the focus from the window, which
// blurs the active element, and it stays the active one.
async function pick(file: File) {
  if (document.activeElement) fireEvent.blur(document.activeElement);
  const input = document.querySelector<HTMLInputElement>("input[type=file]");
  if (!input) throw new Error("No file input");
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
}

describe("FileUpload", () => {
  beforeEach(() => {
    installFakeXhr();
    requestUpload.mockResolvedValue(
      ok({
        uploadUrl: "https://r2.test/key-1",
        key: "key-1",
        contentType: "text/markdown",
      }),
    );
  });

  it("names the bar after the file and gives it the percent sent", async () => {
    setup();
    await pick(FILE);
    act(() => FakeXhr.last().progress(1, 4));

    const bar = screen.getByRole("progressbar", { name: "Upload of notes.md" });
    expect(bar).toHaveAttribute("aria-valuenow", "25");
  });

  it("tells the start and the end in one region, and no percentages", async () => {
    const { status } = setup();
    expect(status).toBeEmptyDOMElement();

    await pick(FILE);
    expect(status).toHaveTextContent("Uploading notes.md");
    act(() => FakeXhr.last().progress(1, 2));
    expect(status).toHaveTextContent("Uploading notes.md");

    act(() => FakeXhr.last().answer(200));
    expect(status).toHaveTextContent("notes.md is uploaded");
    expect(screen.getByRole("status")).toBe(status);
  });

  it("keeps the focus in the field through a failure, a retry and a remove", async () => {
    setup();
    act(() => zone().focus());
    await pick(FILE);
    expect(button("Cancel upload")).toHaveFocus();

    act(() => FakeXhr.last().answer(403));
    expect(button("Retry")).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(button("Cancel upload")).toHaveFocus();

    act(() => FakeXhr.last().answer(200));
    expect(button("Remove the file")).toHaveFocus();

    await userEvent.keyboard("{Enter}");
    expect(zone()).toHaveFocus();
  });

  it("goes back to the zone when a refused file replaces the Retry button", async () => {
    setup();
    act(() => zone().focus());
    await pick(FILE);
    act(() => FakeXhr.last().fail());
    expect(button("Retry")).toHaveFocus();

    await pick(new File(["x"], "virus.exe"));

    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    expect(zone()).toHaveFocus();
  });

  it("leaves the focus alone in another field", async () => {
    setup();
    act(() => zone().focus());
    await pick(FILE);
    await userEvent.click(screen.getByLabelText("Title"));

    act(() => FakeXhr.last().fail());

    expect(screen.getByLabelText("Title")).toHaveFocus();
  });

  it("does not cancel the retry it started when Enter is held", async () => {
    setup();
    act(() => zone().focus());
    await pick(FILE);
    act(() => FakeXhr.last().fail());

    await userEvent.keyboard("{Enter>4/}");

    expect(button("Cancel upload")).toHaveFocus();
    expect(FakeXhr.last().aborted).toBe(false);
  });

  it("speaks the same refusal again for the next file", async () => {
    setup();
    await pick(new File(["x"], "virus.exe"));
    const first = screen.getByRole("alert");
    await pick(new File(["x"], "other.exe"));

    expect(screen.getByRole("alert")).not.toBe(first);
    expect(screen.getByRole("alert")).toHaveTextContent(first.textContent);
  });

  it("does not open the picker for an Enter still held", async () => {
    setup();
    const open = vi.spyOn(HTMLInputElement.prototype, "click");

    fireEvent.keyDown(zone(), { key: "Enter", repeat: true });
    expect(open).not.toHaveBeenCalled();
    fireEvent.keyDown(zone(), { key: "Enter" });
    expect(open).toHaveBeenCalledTimes(1);
    open.mockRestore();
  });
});
