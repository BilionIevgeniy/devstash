import { describe, expect, it } from "vitest";
import {
  firstScript,
  healthProblems,
  problemsOf,
  type Answer,
} from "./post-deploy-smoke";

const answer = (extra: Partial<Answer>): Answer => ({
  status: 200,
  headers: {},
  body: "",
  ...extra,
});

describe("problemsOf", () => {
  it("accepts an answer that meets every expectation", () => {
    expect(
      problemsOf(
        { path: "/", status: 200, headers: ["x-a"], body: "DevStash" },
        answer({ headers: { "x-a": "1" }, body: "<h1>DevStash</h1>" }),
      ),
    ).toEqual([]);
  });

  it("names each thing that is wrong", () => {
    expect(
      problemsOf(
        { path: "/", status: 200, headers: ["x-a"], body: "DevStash" },
        answer({ status: 500, body: "Internal error" }),
      ),
    ).toEqual([
      "status 500, expected 200",
      "no x-a header",
      'the body lacks "DevStash"',
    ]);
  });

  it("checks where a redirect leads, absolute or relative", () => {
    const expected = { path: "/dashboard", status: 307, location: "/sign-in" };
    expect(
      problemsOf(
        expected,
        answer({
          status: 307,
          headers: { location: "https://x.test/sign-in?callbackUrl=%2Fd" },
        }),
      ),
    ).toEqual([]);
    expect(
      problemsOf(
        expected,
        answer({ status: 307, headers: { location: "/error" } }),
      ),
    ).toEqual(['redirects to "/error", expected /sign-in']);
  });
});

describe("healthProblems", () => {
  const healthy = {
    version: "new",
    database: "ok",
    rateLimit: "ok",
    dailyRunAt: "2026-12-30T03:59:00.000Z",
  };

  it("asks for no daily run and no commit it was not given", () => {
    expect(healthProblems({ ...healthy, dailyRunAt: null }, {})).toEqual([]);
  });

  it("does not pass the deployment before, nor one without a version", () => {
    for (const version of ["old", null]) {
      expect(healthProblems({ ...healthy, version }, { sha: "new" })).toEqual([
        `commit ${version} answers, expected new: not live yet, rolled back, or not promoted`,
      ]);
    }
    expect(healthProblems(healthy, { sha: "new" })).toEqual([]);
  });

  it("names a database that does not answer", () => {
    expect(healthProblems({ ...healthy, database: "down" }, {})).toEqual([
      "the database does not answer",
    ]);
  });

  it("names a rate limiter that does not answer", () => {
    expect(healthProblems({ ...healthy, rateLimit: "down" }, {})).toEqual([
      "the rate limiter does not answer, so nobody can sign in with a password",
    ]);
  });

  // The last minute the cron may start, against the check of the same day and
  // of the next one.
  it("tells the run of today from the one of yesterday", () => {
    const check = (at: string) =>
      healthProblems(healthy, { dailyRunBefore: new Date(at) });
    expect(check("2026-12-30T05:17:00Z")).toEqual([]);
    expect(check("2026-12-31T05:17:00Z")).toEqual([
      "the last daily run ended at 2026-12-30T03:59:00.000Z",
    ]);
  });

  it("does not let a run by hand vouch for the next night", () => {
    const byHand = { ...healthy, dailyRunAt: "2026-12-30T08:00:00.000Z" };
    expect(
      healthProblems(byHand, {
        dailyRunBefore: new Date("2026-12-31T05:17:00Z"),
      }),
    ).toHaveLength(1);
  });

  it("does not take a missing time for a good one", () => {
    expect(
      healthProblems(
        { ...healthy, dailyRunAt: null },
        { dailyRunBefore: new Date("2026-12-31T05:17:00Z") },
      ),
    ).toEqual([
      "no time of a daily run: it never ended, or Upstash does not answer",
    ]);
  });
});

describe("firstScript", () => {
  it("finds the script of a page, with its query", () => {
    expect(
      firstScript(
        '<script>x</script><script async="" src="/_next/static/a/b.js?dpl=1"></script>',
      ),
    ).toBe("/_next/static/a/b.js?dpl=1");
  });

  it("takes no script of another place", () => {
    expect(firstScript('<script src="https://x.test/a.js"></script>')).toBe(
      undefined,
    );
  });
});
