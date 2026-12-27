import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import dynamic from "next/dynamic";
import type { ComponentType } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  recoverable,
  type RecoveryFrameProps,
} from "@/components/common/lazy/recoverable";

vi.mock("@/lib/observability/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

interface NoteProps {
  text: string;
  isOpen?: boolean;
}

function Note({ text }: NoteProps) {
  return <p>Note: {text}</p>;
}

function Frame({
  partProps,
  part,
  hasFailed,
  onRetry,
}: RecoveryFrameProps<NoteProps>) {
  if (part) return part;
  if (!hasFailed) return <p>Loading</p>;
  return (
    <button type="button" onClick={onRetry}>
      Retry {partProps.text}
    </button>
  );
}

// Every request for the chunk, settled by the test.
let requests: PromiseWithResolvers<ComponentType<NoteProps>>[] = [];
function importNote() {
  const request = Promise.withResolvers<ComponentType<NoteProps>>();
  requests.push(request);
  return request.promise;
}
const fail = (index: number) =>
  act(async () => requests[index].reject(new Error("Failed to fetch chunk")));
const arrive = (index: number) =>
  act(async () => requests[index].resolve(Note));

describe("recoverable", () => {
  beforeEach(() => {
    requests = [];
  });

  it("asks once more by itself, then offers the retry that brings the part with its present props", async () => {
    const user = userEvent.setup();
    const LazyNote = dynamic(recoverable("palette", importNote, Frame));
    const { rerender } = render(<LazyNote text="one" />);

    await fail(0);
    expect(screen.getByText("Loading")).toBeInTheDocument();
    await fail(1);
    await user.click(screen.getByRole("button", { name: "Retry one" }));
    expect(screen.getByText("Loading")).toBeInTheDocument();
    rerender(<LazyNote text="two" />);
    await arrive(2);

    expect(screen.getByText("Note: two")).toBeInTheDocument();
  });

  it("gives a later mount the part another one has loaded", async () => {
    const LazyNote = dynamic(recoverable("palette", importNote, Frame));
    const first = render(<LazyNote text="one" />);
    await fail(0);
    await arrive(1);
    first.unmount();

    render(<LazyNote text="again" />);

    expect(await screen.findByText("Note: again")).toBeInTheDocument();
    expect(requests).toHaveLength(2);
  });

  it("asks only while the part is needed, and forgets the failure of an earlier need", async () => {
    const LazyNote = dynamic(
      recoverable(
        "palette",
        importNote,
        Frame,
        ({ isOpen }) => isOpen === true,
      ),
    );
    const { rerender } = render(<LazyNote text="one" isOpen={false} />);
    await fail(0);
    expect(requests).toHaveLength(1);

    rerender(<LazyNote text="one" isOpen />);
    await fail(1);
    expect(screen.getByRole("button")).toBeInTheDocument();
    rerender(<LazyNote text="one" isOpen={false} />);
    // A dialog on its way out keeps its message.
    expect(screen.getByRole("button")).toBeInTheDocument();
    rerender(<LazyNote text="one" isOpen />);

    expect(screen.getByText("Loading")).toBeInTheDocument();
    expect(requests).toHaveLength(3);
    await arrive(2);
    expect(screen.getByText("Note: one")).toBeInTheDocument();
  });

  it("does not greet the next need with a failure that arrives late", async () => {
    const LazyNote = dynamic(
      recoverable(
        "palette",
        importNote,
        Frame,
        ({ isOpen }) => isOpen === true,
      ),
    );
    const { rerender } = render(<LazyNote text="one" isOpen={false} />);
    await fail(0);
    rerender(<LazyNote text="one" isOpen />);
    rerender(<LazyNote text="one" isOpen={false} />);
    await fail(1);

    rerender(<LazyNote text="one" isOpen />);

    expect(screen.getByText("Loading")).toBeInTheDocument();
    expect(requests).toHaveLength(3);
  });
});
