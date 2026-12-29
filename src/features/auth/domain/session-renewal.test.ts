import { describe, expect, it } from "vitest";

import {
  isDocumentLoad,
  withoutSessionCookie,
} from "@/features/auth/domain/session-renewal";

describe("isDocumentLoad", () => {
  it.each(["document", null])("knows a document load by %s", (dest) => {
    expect(isDocumentLoad(dest)).toBe(true);
  });

  // `empty` is every fetch: prefetches, soft navigations, Server Actions.
  it.each(["empty", "iframe", "script", ""])("is none for %j", (dest) => {
    expect(isDocumentLoad(dest)).toBe(false);
  });
});

describe("withoutSessionCookie", () => {
  it.each([
    "authjs.session-token=new; Path=/; HttpOnly",
    "__Secure-authjs.session-token=new; Path=/; Secure",
    "__Secure-authjs.session-token.0=part; Path=/",
    "authjs.session-token.1=; Max-Age=0; Path=/",
  ])("takes %s off", (line) => {
    expect(withoutSessionCookie([line])).toEqual([]);
  });

  it("keeps every other cookie, in order", () => {
    const others = [
      "authjs.csrf-token=a; Path=/",
      "authjs.callback-url=b; Path=/",
      "my-authjs.session-token=c",
      "devstash-locale=de; Path=/",
    ];
    expect(
      withoutSessionCookie([
        others[0],
        "authjs.session-token=new; Path=/",
        ...others.slice(1),
      ]),
    ).toEqual(others);
  });
});
