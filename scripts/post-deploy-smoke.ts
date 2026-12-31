// What the live site must answer: run by .github/workflows/post-deploy.yml after
// Vercel reports a successful production deployment and once a day, against the
// live domain (ADR 0044). A red run means the site is broken for visitors
// although the build passed (a missing variable, a database that does not
// answer), or that the daily run did not come. No imports, so Node runs it as it
// is, with no install: the checks are pure and unit-tested.

export interface Expectation {
  path: string;
  status: number;
  /** For a redirect, where it must lead (the start of the Location). */
  location?: string;
  /** Headers that must be present. */
  headers?: string[];
  /** Text the body must contain. */
  body?: string;
}

export interface Answer {
  status: number;
  headers: Record<string, string>;
  body: string;
}

export const EXPECTATIONS: Expectation[] = [
  {
    path: "/",
    status: 200,
    headers: ["content-security-policy", "strict-transport-security"],
    body: "DevStash",
  },
  { path: "/de", status: 200, body: "DevStash" },
  { path: "/sign-in", status: 200, body: "<form" },
  { path: "/register", status: 200, body: "<form" },
  { path: "/dashboard", status: 307, location: "/sign-in" },
  // Auth.js answers with its secret in place. Without a cookie it reads no
  // database: that is what /api/health is asked for.
  { path: "/api/auth/session", status: 200, body: "null" },
  { path: "/impressum", status: 200 },
  { path: "/robots.txt", status: 200, body: "Sitemap:" },
];

// What is wrong with an answer, or nothing.
export function problemsOf(expected: Expectation, answer: Answer): string[] {
  const problems: string[] = [];
  if (answer.status !== expected.status) {
    problems.push(`status ${answer.status}, expected ${expected.status}`);
  }
  if (expected.location) {
    const location = answer.headers.location ?? "";
    const path = location.startsWith("http")
      ? new URL(location).pathname
      : location.split("?")[0];
    if (!path.startsWith(expected.location)) {
      problems.push(
        `redirects to "${location}", expected ${expected.location}`,
      );
    }
  }
  for (const header of expected.headers ?? []) {
    if (!answer.headers[header]) problems.push(`no ${header} header`);
  }
  if (expected.body && !answer.body.includes(expected.body)) {
    problems.push(`the body lacks "${expected.body}"`);
  }
  return problems;
}

/** What src/app/api/health/route.ts answers. */
export interface Health {
  version: string | null;
  database: string;
  rateLimit: string;
  dailyRunAt: string | null;
}

export interface HealthDemands {
  /** The commit whose deployment was reported; unset, any version is fine. */
  sha?: string;
  /** Whether the daily run must have come, and what time it is. */
  dailyRunBefore?: Date;
}

// The hour (UTC) of the cron in vercel.json, which Hobby starts within it. The
// run must be of this day and not younger than so many hours: one by hand the
// morning before would vouch for a night that never came.
const CRON_HOUR = 3;

function lastCronStart(now: Date): number {
  const start = new Date(now);
  start.setUTCHours(CRON_HOUR, 0, 0, 0);
  // Asked before the hour of the cron: the night before is the last one due.
  if (start > now) start.setUTCDate(start.getUTCDate() - 1);
  return start.getTime();
}

export function healthProblems(
  health: Health,
  { sha, dailyRunBefore }: HealthDemands,
): string[] {
  const problems: string[] = [];
  if (health.database !== "ok") problems.push("the database does not answer");
  if (health.rateLimit !== "ok") {
    problems.push(
      "the rate limiter does not answer, so nobody can sign in with a password",
    );
  }
  if (sha && health.version !== sha) {
    problems.push(
      `commit ${health.version} answers, expected ${sha}: not live yet, rolled back, or not promoted`,
    );
  }
  if (dailyRunBefore) {
    const ranAt = Date.parse(health.dailyRunAt ?? "");
    if (Number.isNaN(ranAt)) {
      problems.push(
        "no time of a daily run: it never ended, or Upstash does not answer",
      );
    } else if (ranAt < lastCronStart(dailyRunBefore)) {
      problems.push(`the last daily run ended at ${health.dailyRunAt}`);
    }
  }
  return problems;
}

const HEALTH_PATH = "/api/health";
const ATTEMPTS = 5;
const WAIT_MS = 15_000;
// A site that takes the connection and never answers is broken too.
const ANSWER_TIMEOUT_MS = 10_000;

async function answerOf(origin: string, path: string): Promise<Answer> {
  const response = await fetch(new URL(path, origin), {
    redirect: "manual",
    signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
  });
  return {
    status: response.status,
    headers: Object.fromEntries(response.headers),
    body: await response.text(),
  };
}

async function healthFailures(
  origin: string,
  demands: HealthDemands,
): Promise<string[]> {
  const { status, body } = await answerOf(origin, HEALTH_PATH);
  // 503 is its answer without one of the two, with the same body.
  if (status !== 200 && status !== 503) return [`status ${status}`];
  return healthProblems(JSON.parse(body) as Health, demands);
}

async function named(
  path: string,
  check: () => Promise<string[]>,
): Promise<string[]> {
  try {
    return (await check()).map((problem) => `${path}: ${problem}`);
  } catch (error) {
    return [`${path}: ${(error as Error).message}`];
  }
}

// The first script the page names. A page answers 200 with its HTML whole while
// the scripts behind it are gone, and then no button works.
export function firstScript(html: string): string | undefined {
  return /<script[^>]+src="(\/_next\/static\/[^"]+\.js[^"]*)"/.exec(html)?.[1];
}

const SCRIPT_PAGE = "/sign-in";

async function scriptFailures(origin: string): Promise<string[]> {
  const path = firstScript((await answerOf(origin, SCRIPT_PAGE)).body);
  if (!path) return ["names no script"];
  const { status, headers } = await answerOf(origin, path);
  const isScript = headers["content-type"]?.includes("javascript");
  return status === 200 && isScript
    ? []
    : [`its script answers ${status} ${headers["content-type"]}`];
}

async function failures(
  origin: string,
  demands: HealthDemands,
): Promise<string[]> {
  // First and alone: the pages asked after it come from the version it names.
  const health = await named(HEALTH_PATH, () =>
    healthFailures(origin, demands),
  );
  const pages = await Promise.all(
    EXPECTATIONS.map((expected) =>
      named(expected.path, async () =>
        problemsOf(expected, await answerOf(origin, expected.path)),
      ),
    ),
  );
  const script = await named(SCRIPT_PAGE, () => scriptFailures(origin));
  return [...health, ...pages.flat(), ...script];
}

// The domain may still point at the deployment before for a few seconds, and
// a cold function may answer slowly: a failed round is repeated.
async function main(): Promise<void> {
  const origin = process.env.SMOKE_ORIGIN;
  if (!origin) throw new Error("SMOKE_ORIGIN is not set");
  const demands: HealthDemands = {
    sha: process.env.SMOKE_SHA || undefined,
    dailyRunBefore:
      process.env.SMOKE_DAILY_RUN === "1" ? new Date() : undefined,
  };
  for (let attempt = 1; ; attempt++) {
    const found = await failures(origin, demands);
    if (found.length === 0) {
      console.log(`${origin}: all ${EXPECTATIONS.length + 2} checks passed`);
      return;
    }
    // Each round, also the ones that a later round makes good.
    console.log(`Attempt ${attempt}: ${found.length} failed`);
    for (const failure of found) console.error(failure);
    if (attempt === ATTEMPTS) {
      process.exitCode = 1;
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  }
}

if (process.argv[1]?.endsWith("post-deploy-smoke.ts")) await main();
