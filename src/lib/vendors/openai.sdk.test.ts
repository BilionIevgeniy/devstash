import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

// What the installed SDK does with a bad answer, over a stubbed fetch: the
// rules of openai.ts lean on it, and a mocked SDK would hide a change.
const fetchMock = vi.fn<typeof fetch>();

const shared = {
  model: "gpt-6-luna",
  instructions: "Do it.",
  input: "<item>x</item>",
  effort: "none",
  verbosity: "low",
  maxOutputTokens: 300,
  userId: "user-1",
} as const;

const tagsRequest = {
  ...shared,
  operation: "auto-tags",
  schema: z.object({ tags: z.array(z.string()) }),
  schemaName: "tag_suggestions",
  timeoutMs: 10_000,
};

function sse(...events: Record<string, unknown>[]): Response {
  const body = events
    .map(
      (event) =>
        `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`,
    )
    .join("");
  return new Response(body, {
    headers: { "content-type": "text/event-stream" },
  });
}

const created = {
  type: "response.created",
  response: { id: "r", object: "response", status: "in_progress", output: [] },
};
const textStarted = [
  created,
  {
    type: "response.output_item.added",
    output_index: 0,
    item: { type: "message", id: "m", role: "assistant", content: [] },
  },
  {
    type: "response.content_part.added",
    item_id: "m",
    output_index: 0,
    content_index: 0,
    part: { type: "output_text", text: "", annotations: [] },
  },
  {
    type: "response.output_text.delta",
    item_id: "m",
    output_index: 0,
    content_index: 0,
    delta: "Half",
  },
];

// A fresh module per test: the client keeps the fetch it was created with.
async function load() {
  vi.resetModules();
  return {
    ...(await import("@/lib/vendors/openai")),
    ...(await import("@/lib/vendors/openai-errors")),
  };
}

async function readStream() {
  const { aiErrorKind, streamText } = await load();
  const chunks: string[] = [];
  try {
    for await (const chunk of streamText({
      ...shared,
      operation: "explain",
      connectTimeoutMs: 5_000,
      signal: new AbortController().signal,
    })) {
      chunks.push(chunk);
    }
  } catch (error) {
    return { chunks, error, kind: aiErrorKind(error) };
  }
  return { chunks, error: null, kind: null };
}

describe("the OpenAI SDK as openai.ts expects it", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("OPENAI_API_KEY", "sk-test");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("ends a body that stops early as an interrupted answer", async () => {
    fetchMock.mockResolvedValue(sse(...textStarted));

    const { chunks, error, kind } = await readStream();

    expect(chunks).toEqual(["Half"]);
    expect(error).toMatchObject({ reason: "interrupted" });
    expect(kind).toBe("failed");
  });

  it.each([
    ["server_error", "busy"],
    ["insufficient_quota", "unavailable"],
  ])("throws an error event with its code %s", async (code, expected) => {
    fetchMock.mockResolvedValue(
      sse(created, { type: "error", code, message: "x", param: null }),
    );

    const { chunks, kind } = await readStream();

    expect(chunks).toEqual([]);
    expect(kind).toBe(expected);
  });

  // A real server, since the message is Node's own.
  it("takes a one-answer call whose body breaks off for a busy service", async () => {
    vi.unstubAllGlobals();
    const server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.write('{"id":', () => response.destroy());
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "localhost", resolve),
    );
    const { port } = server.address() as AddressInfo;
    vi.stubEnv("OPENAI_BASE_URL", `http://localhost:${port}/v1`);
    const { aiErrorKind, generateStructured } = await load();

    const error: unknown = await generateStructured(tagsRequest).catch(
      (caught: unknown) => caught,
    );
    server.close();

    expect(aiErrorKind(error)).toBe("busy");
  });

  it("does not wait past the deadline when OpenAI asks for more time", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () =>
      Response.json(
        { error: { code: "rate_limit_exceeded", message: "x" } },
        { status: 429, headers: { "retry-after": "50" } },
      ),
    );
    const { aiErrorKind, generateStructured } = await load();

    const settled = vi.fn();
    void generateStructured(tagsRequest).catch(settled);
    await vi.advanceTimersByTimeAsync(19_000);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_100);

    expect(settled).toHaveBeenCalledOnce();
    expect(aiErrorKind(settled.mock.calls[0][0])).toBe("timeout");
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
