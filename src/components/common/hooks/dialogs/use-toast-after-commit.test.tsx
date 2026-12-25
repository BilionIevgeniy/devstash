import { act, render, screen } from "../../../../../test/intl";
import {
  Activity,
  StrictMode,
  Suspense,
  createRef,
  startTransition,
  use,
  useImperativeHandle,
  useState,
  type Ref,
} from "react";
import { describe, expect, it, vi } from "vitest";

import { useToastAfterCommit } from "@/components/common/hooks/dialogs/use-toast-after-commit";

// What the screen shows after the save: it suspends on `answer` like a
// refreshed page that is still streaming.
function Saved({ answer }: { answer: Promise<string> }) {
  return <p>{use(answer)}</p>;
}

interface Controls {
  save: (answer: Promise<string>, show: () => void) => void;
}

// A form that the save replaces by the saved view (`replace`), or one that
// stays and shows the saved view beside it.
function Host({ ref, replace }: { ref: Ref<Controls>; replace: boolean }) {
  const [answer, setAnswer] = useState<Promise<string> | null>(null);
  const queueToast = useToastAfterCommit();
  useImperativeHandle(ref, () => ({
    save: (next, show) =>
      startTransition(() => {
        setAnswer(next);
        queueToast(show);
      }),
  }));
  return (
    <>
      {(!replace || !answer) && <form aria-label="Edit" />}
      <Suspense fallback={null}>{answer && <Saved answer={answer} />}</Suspense>
    </>
  );
}

// The form owns the hook and the save replaces it, as the edit form is
// replaced by the read view.
function Form({ ref, onClose }: { ref: Ref<Controls>; onClose: () => void }) {
  const queueToast = useToastAfterCommit();
  useImperativeHandle(ref, () => ({
    save: (_answer, show) =>
      startTransition(() => {
        onClose();
        queueToast(show);
      }),
  }));
  return <form aria-label="Edit" />;
}

function Closing({ ref }: { ref: Ref<Controls> }) {
  const [isOpen, setIsOpen] = useState(true);
  return isOpen ? (
    <Form ref={ref} onClose={() => setIsOpen(false)} />
  ) : (
    <p>Read view</p>
  );
}

// The handle of the component under test, read once it has rendered.
function controlsRef() {
  const ref = createRef<Controls>();
  return {
    ref,
    save: (answer: Promise<string>, show: () => void) =>
      ref.current?.save(answer, show),
  };
}

const formOnScreen = () =>
  screen.queryByRole("form", { name: "Edit" }) !== null;

describe("useToastAfterCommit", () => {
  it("waits while the transition's screen is suspended, then shows once", async () => {
    const controls = controlsRef();
    const answer = Promise.withResolvers<string>();
    const show = vi.fn();
    render(<Host ref={controls.ref} replace />);

    await act(async () => controls.save(answer.promise, show));
    expect(show).not.toHaveBeenCalled();
    expect(formOnScreen()).toBe(true);

    await act(async () => answer.resolve("Saved title"));

    expect(await screen.findByText("Saved title")).toBeInTheDocument();
    expect(show).toHaveBeenCalledOnce();
  });

  it("shows after the commit when the component stays on screen", async () => {
    const controls = controlsRef();
    const show = vi.fn(() => formOnScreen());
    render(<Host ref={controls.ref} replace={false} />);

    await act(async () => controls.save(Promise.resolve("Saved"), show));

    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(show).toHaveBeenCalledOnce();
  });

  it("shows once the form that the commit removes is out of the page", async () => {
    const controls = controlsRef();
    const seen: boolean[] = [];
    render(<Closing ref={controls.ref} />);

    await act(async () =>
      controls.save(Promise.resolve(""), () => seen.push(formOnScreen())),
    );

    expect(screen.getByText("Read view")).toBeInTheDocument();
    expect(seen).toEqual([false]);
  });

  it("shows at once when the component is already gone", () => {
    const controls = controlsRef();
    const show = vi.fn();
    const { unmount } = render(<Host ref={controls.ref} replace />);
    const handle = controls.ref.current;
    unmount();

    handle?.save(Promise.resolve(""), show);

    expect(show).toHaveBeenCalledOnce();
  });

  it("flushes a pending toast when its route is hidden, and never again on return", async () => {
    const controls = controlsRef();
    const answer = Promise.withResolvers<string>();
    const show = vi.fn();
    const { rerender } = render(
      <Activity mode="visible">
        <Host ref={controls.ref} replace />
      </Activity>,
    );
    await act(async () => controls.save(answer.promise, show));

    await act(async () =>
      rerender(
        <Activity mode="hidden">
          <Host ref={controls.ref} replace />
        </Activity>,
      ),
    );
    expect(show).toHaveBeenCalledOnce();

    await act(async () => answer.resolve("Saved"));
    await act(async () =>
      rerender(
        <Activity mode="visible">
          <Host ref={controls.ref} replace />
        </Activity>,
      ),
    );
    expect(show).toHaveBeenCalledOnce();
  });

  it("waits for the commit again after a hidden route is shown", async () => {
    const controls = controlsRef();
    const show = vi.fn();
    const answer = Promise.withResolvers<string>();
    const { rerender } = render(
      <Activity mode="hidden">
        <Host ref={controls.ref} replace={false} />
      </Activity>,
    );
    await act(async () =>
      rerender(
        <Activity mode="visible">
          <Host ref={controls.ref} replace={false} />
        </Activity>,
      ),
    );

    await act(async () => controls.save(answer.promise, show));
    expect(show).not.toHaveBeenCalled();

    await act(async () => answer.resolve("Saved"));
    expect(show).toHaveBeenCalledOnce();
  });

  it("shows once under StrictMode", async () => {
    const controls = controlsRef();
    const show = vi.fn();
    render(
      <StrictMode>
        <Host ref={controls.ref} replace={false} />
      </StrictMode>,
    );

    await act(async () => controls.save(Promise.resolve("Saved"), show));

    expect(show).toHaveBeenCalledOnce();
  });
});
