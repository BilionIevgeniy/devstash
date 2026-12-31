import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Locale } from "@/i18n/config";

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

// The module keeps the choice for the document, so every test loads its own.
async function load() {
  const { LocaleSync } = await import("./LocaleSync");
  const { announceLocale } = await import("./locale-channel");
  return { LocaleSync, announceLocale };
}

function hear(data: unknown) {
  act(() => FakeChannel.last?.hear(data));
}

// Later than any choice of the test before it, unless it says when.
let clock = 1;
function choice(locale: string, at = clock++) {
  return { locale, at };
}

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
  it("asks the server again when another tab chose another language", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);
    expect(refresh).not.toHaveBeenCalled();

    hear(choice("de"));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does nothing for its own language or for what is no language", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);

    hear(choice("en"));
    hear(choice("fr"));
    hear({ locale: "de" });
    hear("de");
    expect(refresh).not.toHaveBeenCalled();
  });

  // Hidden, or not there yet, when the choice was made: the homepage's link
  // and then Back to a sign-in page of the same document.
  it("follows a choice made while it was away", async () => {
    const { LocaleSync, announceLocale } = await load();
    announceLocale("de");
    expect(FakeChannel.sent).toEqual([
      "which",
      { locale: "de", at: expect.any(Number) },
    ]);
    expect(refresh).not.toHaveBeenCalled();

    render(<LocaleSync />);
    expect(refresh).toHaveBeenCalledOnce();
  });

  // Its HTML has the old language, and the message came before its scripts.
  it("asks the other tabs what was chosen while it loaded", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);
    expect(FakeChannel.sent).toEqual(["which"]);
  });

  it("answers a tab that asks, once there was a choice", async () => {
    const { LocaleSync, announceLocale } = await load();
    render(<LocaleSync />, { locale: "de" });
    hear("which");
    expect(FakeChannel.sent).toEqual(["which"]);

    act(() => announceLocale("de"));
    hear("which");
    const [, told, answered] = FakeChannel.sent;
    expect(told).toMatchObject({ locale: "de" });
    expect(answered).toEqual(told);
  });

  // An answer to another tab's question goes to everybody, late or not.
  it("takes no older choice over a newer one", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />, { locale: "de" });
    hear(choice("de", 20));
    hear(choice("en", 10));
    expect(refresh).not.toHaveBeenCalled();
  });

  it("does not refresh the tab that chose", async () => {
    const { LocaleSync, announceLocale } = await load();
    render(<LocaleSync />, { locale: "de" });

    act(() => announceLocale("de"));
    expect(refresh).not.toHaveBeenCalled();
  });

  // The homepage's link: its request ends when the sign-in page is there.
  it("follows a choice of this document that was stored late", async () => {
    const { LocaleSync, announceLocale } = await load();
    render(<LocaleSync />);

    act(() => announceLocale("de", { hereToo: true }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("asks once for a page of the back-forward cache", async () => {
    const { LocaleSync } = await load();
    render(<LocaleSync />);

    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: false }),
    );
    expect(refresh).not.toHaveBeenCalled();
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
    expect(refresh).toHaveBeenCalledOnce();
  });

  // en → de → en before the refresh of the first has landed.
  it("compares again when the language it shows has changed", async () => {
    const { LocaleSync } = await load();
    const { NextIntlClientProvider } = await import("next-intl");
    const at = (locale: Locale) => (
      <NextIntlClientProvider locale={locale} messages={{}}>
        <LocaleSync />
      </NextIntlClientProvider>
    );
    const { rerender } = render(at("en"));
    hear(choice("de"));
    hear(choice("en"));
    expect(refresh).toHaveBeenCalledOnce();

    rerender(at("de"));
    expect(refresh).toHaveBeenCalledTimes(2);
  });
});
