import { act, Activity } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { render } from "../../../../test/intl";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

// The other tabs: jsdom has no BroadcastChannel, and Node's own would keep the
// worker alive. One instance is one document's channel.
class FakeChannel {
  static sent: unknown[] = [];
  static last: FakeChannel | undefined;
  private listener: ((event: { data: unknown }) => void) | undefined;
  constructor() {
    FakeChannel.last = this;
  }
  addEventListener(_: string, listener: (event: { data: unknown }) => void) {
    this.listener = listener;
  }
  postMessage(data: unknown) {
    FakeChannel.sent.push(data);
  }
  hear(data: unknown) {
    this.listener?.({ data });
  }
}

// The module counts the changes of a document, so every test loads its own.
async function load() {
  const { LocaleSync } = await import("./LocaleSync");
  const { announceLanguageChange } = await import("./locale-channel");
  return { LocaleSync, announceLanguageChange };
}

function hear(data: unknown) {
  act(() => FakeChannel.last?.hear(data));
}

const LATER = Date.now() + 60_000;
const BEFORE_LOAD = Date.now() - performance.now() - 1_000;

beforeEach(() => {
  vi.resetModules();
  FakeChannel.sent = [];
  FakeChannel.last = undefined;
  vi.stubGlobal("BroadcastChannel", FakeChannel);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("LocaleSync", () => {
  it("asks the server after every change in another tab", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);
    expect(refresh).not.toHaveBeenCalled();

    hear({ type: "changed", at: LATER });
    expect(refresh).toHaveBeenCalledOnce();
    // Its refresh may have left before the second cookie was written.
    hear({ type: "changed", at: LATER });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  // The cookie: this tab's choice, then the other's. The scripts: the other's,
  // then this one's, so a comparison of times would keep the wrong language.
  it("follows a tab whose clock says it chose earlier", async () => {
    const { LocaleSync, announceLanguageChange } = await load();
    render(<LocaleSync />, { locale: "de" });

    act(() => announceLanguageChange());
    expect(refresh).not.toHaveBeenCalled();
    hear({ type: "changed", at: Date.now() - 5_000 });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("hears nothing in a message of another shape", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);

    for (const data of ["de", null, { locale: "de", at: LATER }, { at: 1 }]) {
      hear(data);
    }
    hear({ type: "changed" });
    expect(refresh).not.toHaveBeenCalled();
  });

  // The homepage's link, and then a sign-in page of the same document.
  it("follows a change made before it was there", async () => {
    const { LocaleSync, announceLanguageChange } = await load();
    announceLanguageChange();
    render(<LocaleSync />);

    expect(refresh).toHaveBeenCalledOnce();
  });

  it("follows on its return what it missed while it was hidden", async () => {
    const { LocaleSync } = await load();
    const at = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <LocaleSync />
      </Activity>
    );
    const { rerender } = render(at("visible"));
    rerender(at("hidden"));
    hear({ type: "changed", at: LATER });
    expect(refresh).not.toHaveBeenCalled();

    rerender(at("visible"));
    expect(refresh).toHaveBeenCalledOnce();
    rerender(at("hidden"));
    rerender(at("visible"));
    expect(refresh).toHaveBeenCalledOnce();
  });

  // Its request ends when the sign-in page is there.
  it("follows a change of this document that was stored late", async () => {
    const { LocaleSync, announceLanguageChange } = await load();
    render(<LocaleSync />);

    act(() => announceLanguageChange({ hereToo: true }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("asks once for a page of the back-forward cache", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);
    const show = (persisted: boolean) =>
      act(() => {
        window.dispatchEvent(
          new PageTransitionEvent("pageshow", { persisted }),
        );
      });

    show(false);
    expect(refresh).not.toHaveBeenCalled();
    show(true);
    expect(refresh).toHaveBeenCalledOnce();
  });
});

describe("LocaleSync in a hidden layout", () => {
  it("asks on its return when the page came from the back-forward cache", async () => {
    const { LocaleSync } = await load();
    const at = (mode: "visible" | "hidden") => (
      <Activity mode={mode}>
        <LocaleSync />
      </Activity>
    );
    const { rerender } = render(at("visible"));
    rerender(at("hidden"));
    act(() => {
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      );
    });
    expect(refresh).not.toHaveBeenCalled();

    rerender(at("visible"));
    expect(refresh).toHaveBeenCalledOnce();
  });
});

// Its HTML has the old language, and the message came before its scripts.
describe("a document that was still loading", () => {
  it("asks the other tabs", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);

    expect(FakeChannel.sent).toEqual([{ type: "which" }]);
  });

  it("follows the change that came after its load began, once", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);

    hear({ type: "known", at: BEFORE_LOAD });
    expect(refresh).not.toHaveBeenCalled();
    hear({ type: "known", at: LATER });
    hear({ type: "known", at: LATER });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("takes no answer about a change it has followed, whatever came last", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);

    hear({ type: "changed", at: LATER });
    hear({ type: "changed", at: LATER - 1_000 });
    hear({ type: "known", at: LATER });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("is answered by a tab that knows of a change, and only by one", async () => {
    const { LocaleSync, announceLanguageChange } = await load();
    render(<LocaleSync />);
    FakeChannel.sent = [];
    hear({ type: "which" });
    expect(FakeChannel.sent).toEqual([]);

    act(() => announceLanguageChange());
    hear({ type: "which" });
    expect(FakeChannel.sent).toEqual([
      { type: "changed", at: expect.any(Number) },
      { type: "known", at: expect.any(Number) },
    ]);
  });
});
