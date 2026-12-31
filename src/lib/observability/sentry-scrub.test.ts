import type { ErrorEvent } from "@sentry/nextjs";
import { describe, expect, it } from "vitest";
import { SAFE_MESSAGE_TAG, scrubEvent } from "@/lib/observability/sentry-scrub";

// The shape of an event for a failed request, with everything the SDK or the
// error could carry that must not reach Sentry.
function leakyEvent(overrides: Partial<ErrorEvent> = {}): ErrorEvent {
  return {
    type: undefined,
    event_id: "evt1",
    level: "error",
    environment: "production",
    release: "build-1",
    platform: "node",
    server_name: "ip-10-1-1-1.ec2.internal",
    transaction: "GET /reset-password?token=TOKEN123",
    request: {
      url: "https://devstash.test/reset-password?token=TOKEN123&email=alice@example.com#top",
      method: "GET",
      headers: { cookie: "authjs.session-token=COOKIE123", referer: "REFERER" },
      cookies: { "authjs.session-token": "COOKIE123" },
      data: { password: "hunter2" },
      query_string: "token=TOKEN123",
      env: { REMOTE_ADDR: "203.0.113.7" },
    },
    contexts: {
      nextjs: {
        request_path: "/reset-password?token=TOKEN123&email=alice@example.com",
        router_kind: "App Router",
        router_path: "/reset-password",
        route_type: "render",
      },
      browser: { name: "Chrome", version: "130" },
      culture: { timezone: "Europe/Berlin", locale: "de-DE" },
      trace: { trace_id: "t1", span_id: "s1" },
    },
    user: {
      id: "cuid1",
      email: "alice@example.com",
      ip_address: "203.0.113.7",
      username: "alice",
    },
    breadcrumbs: [{ message: "clicked Secret plan" }],
    extra: { title: "Secret plan" },
    modules: { prisma: "7.10.1" },
    exception: {
      values: [
        {
          type: "PrismaClientKnownRequestError",
          value:
            'Invalid invocation { title: "Secret plan" } alice@example.com',
          mechanism: {
            type: "auto.function.nextjs.on_request_error",
            handled: false,
            data: { detail: "alice@example.com" },
          },
          stacktrace: {
            frames: [
              {
                filename: "/app/.next/server/item.js?v=VERSION123",
                function: "createItem",
                lineno: 41,
                colno: 9,
                in_app: true,
                debug_id: "debug-1",
                vars: { password: "hunter2" },
                context_line: "const secret = 'SOURCE123'",
                pre_context: ["before SOURCE123"],
                post_context: ["after SOURCE123"],
              },
            ],
          },
        },
      ],
    },
    ...overrides,
  };
}

describe("scrubEvent", () => {
  it("lets nothing sensitive through", () => {
    const sent = JSON.stringify(scrubEvent(leakyEvent()));

    for (const secret of [
      "TOKEN123",
      "COOKIE123",
      "REFERER",
      "hunter2",
      "alice",
      "203.0.113.7",
      "Secret plan",
      "SOURCE123",
      "VERSION123",
      "ip-10-1-1-1",
      "Europe/Berlin",
      "7.10.1",
    ]) {
      expect(sent).not.toContain(secret);
    }
  });

  it("keeps what finds the failure: route, kind, class, frame, release", () => {
    const event = scrubEvent(leakyEvent());

    expect(event.transaction).toBe("GET /reset-password");
    expect(event.release).toBe("build-1");
    expect(event.environment).toBe("production");
    expect(event.contexts?.nextjs).toEqual({
      request_path: "/reset-password",
      router_kind: "App Router",
      router_path: "/reset-password",
      route_type: "render",
    });
    expect(event.contexts?.browser).toEqual({ name: "Chrome", version: "130" });
    expect(event.exception?.values?.[0]).toMatchObject({
      type: "PrismaClientKnownRequestError",
      mechanism: {
        type: "auto.function.nextjs.on_request_error",
        handled: false,
      },
      stacktrace: {
        frames: [
          {
            filename: "/app/.next/server/item.js",
            function: "createItem",
            lineno: 41,
            colno: 9,
            in_app: true,
            debug_id: "debug-1",
          },
        ],
      },
    });
  });

  it("reduces the request to its method and its URL without the query", () => {
    expect(scrubEvent(leakyEvent()).request).toEqual({
      method: "GET",
      url: "https://devstash.test/reset-password",
    });
  });

  it("reduces the user to the id", () => {
    expect(scrubEvent(leakyEvent()).user).toEqual({ id: "cuid1" });
    expect(
      scrubEvent(leakyEvent({ user: { email: "a@b.co" } })).user,
    ).toBeUndefined();
  });

  it("blanks the message of an event that is not marked safe", () => {
    const event = scrubEvent(leakyEvent());

    expect(event.exception?.values?.[0].value).toBeUndefined();
    expect(event.message).toBeUndefined();
  });

  it("keeps a message that the calling code wrote, without an email", () => {
    const marked = leakyEvent({
      tags: { [SAFE_MESSAGE_TAG]: "1", userId: "cuid1" },
      message: "Mail to alice@example.com failed",
      exception: {
        values: [{ type: "Error", value: "Creating the item failed" }],
      },
    });

    const event = scrubEvent(marked);

    expect(event.exception?.values?.[0].value).toBe("Creating the item failed");
    expect(event.message).toBe("Mail to [email] failed");
    expect(event.tags).toEqual({ userId: "cuid1" });
  });

  it("redacts an email in a tag it keeps", () => {
    const event = scrubEvent(
      leakyEvent({
        tags: {
          digest: "1234567890",
          errorStatus: 500,
          ownerId: "alice@example.com",
          otherId: undefined,
        },
      }),
    );

    expect(event.tags).toEqual({
      digest: "1234567890",
      errorStatus: 500,
      ownerId: "[email]",
    });
  });

  it("keeps the debug ids and the processing metadata the SDK needs", () => {
    const event = scrubEvent(
      leakyEvent({
        debug_meta: {
          images: [{ type: "sourcemap", code_file: "a.js", debug_id: "d1" }],
        },
        sdkProcessingMetadata: { dynamicSamplingContext: { trace_id: "t1" } },
      }),
    );

    expect(event.debug_meta?.images).toHaveLength(1);
    expect(event.sdkProcessingMetadata).toEqual({
      dynamicSamplingContext: { trace_id: "t1" },
    });
  });

  it("passes an event that has none of the optional parts", () => {
    expect(scrubEvent({ type: undefined, event_id: "evt2" })).toMatchObject({
      event_id: "evt2",
    });
  });
});

// The address of a custom type's page is made of the name its user gave it.
describe("the name of a custom type", () => {
  const PAGE = "https://devstash.test/items/therapie-notizen";

  it("leaves in no part of a server event", () => {
    const scrubbed = scrubEvent({
      type: undefined,
      transaction: "GET /items/therapie-notizen/cm1abc",
      request: { method: "GET", url: `${PAGE}/cm1abc?sort=title` },
      contexts: { nextjs: { request_path: "/items/therapie-notizen/cm1abc" } },
    });

    expect(JSON.stringify(scrubbed)).not.toContain("therapie");
    expect(scrubbed.request?.url).toBe(
      "https://devstash.test/items/[type]/cm1abc",
    );
    expect(scrubbed.transaction).toBe("GET /items/[type]/cm1abc");
  });

  it("does not take a path of our API for a page", () => {
    const { request } = scrubEvent({
      type: undefined,
      request: { url: "https://devstash.test/api/items/cm1abc" },
    });
    expect(request?.url).toBe("https://devstash.test/api/items/cm1abc");
  });
});

describe("the tags of an event", () => {
  it("are the ones our code sets, and none that somebody adds", () => {
    const scrubbed = scrubEvent({
      type: undefined,
      fingerprint: ["Salary talk"],
      tags: {
        itemId: "cm1abc",
        digest: "123",
        errorCode: "P2002",
        errorStatus: "500",
        title: "Salary talk",
      },
    });

    expect(scrubbed.tags).toEqual({
      itemId: "cm1abc",
      digest: "123",
      errorCode: "P2002",
      errorStatus: "500",
    });
    expect(JSON.stringify(scrubbed)).not.toContain("Salary");
  });
});

// The frames as the SDK hands them over in the browser: its integration has
// already put "app://" in the place of the origin (the real one is in
// sentry-client-integrations.test.tsx).
describe("the frames of an event", () => {
  function framesOf(...filenames: string[]) {
    const event = scrubEvent({
      type: undefined,
      exception: {
        values: [
          {
            stacktrace: {
              frames: filenames.map((filename) => ({
                filename,
                abs_path: filename,
                function: `called in ${filename}`,
                lineno: 1,
              })),
            },
          },
        ],
      },
    });
    return event.exception?.values?.[0].stacktrace?.frames;
  }

  it("keep the files of the build, the packages and Node", () => {
    const files = [
      "app:///_next/static/chunks/items/ab.js",
      "app:///_next/server/chunks/ssr/ab.js",
      "app:///monaco/0.58.0/vs/editor/editor.main.js",
      "/var/task/node_modules/@prisma/client/runtime/client.js",
      "/var/task/___next_launcher.cjs",
      "node:internal/process/task_queues",
    ];
    expect(framesOf(...files)?.map(({ filename }) => filename)).toEqual(files);
  });

  it("say nothing of a page, nor of a line of the message that looks like a frame", () => {
    const frames = framesOf(
      "app:///items/therapie-notizen",
      "app:///plan",
      "/tmp/plan.txt",
      "/Users/anna/src/plan.ts",
      "app:///items/src?from=/_next/therapie",
    );
    expect(JSON.stringify(frames)).not.toMatch(/therapie|plan/);
    expect(frames?.[0]).toMatchObject({
      filename: "[outside the build]",
      lineno: 1,
    });
  });
});
