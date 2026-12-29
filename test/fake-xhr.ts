import { vi } from "vitest";

// An XMLHttpRequest a test drives by hand: it records what was sent, and the
// test lets the progress and the answer through. As in the browser, an abort
// says so itself (`onabort`), nothing arrives after it, and every end of a
// request is followed by `onloadend`.
export class FakeXhr {
  static requests: FakeXhr[] = [];

  static last(): FakeXhr {
    const request = FakeXhr.requests.at(-1);
    if (!request) throw new Error("No request was started");
    return request;
  }

  upload: { onprogress: ((event: object) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  onloadend: (() => void) | null = null;
  timeout = 0;
  status = 0;
  method = "";
  url = "";
  headers: Record<string, string> = {};
  body: unknown = null;
  aborted = false;
  private ended = false;

  constructor() {
    FakeXhr.requests.push(this);
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }

  send(body: unknown) {
    this.body = body;
  }

  abort() {
    if (this.aborted || this.ended) return;
    this.aborted = true;
    this.end(this.onabort);
  }

  progress(loaded: number, total: number, lengthComputable = true) {
    if (this.aborted) return;
    this.upload.onprogress?.({ loaded, total, lengthComputable });
  }

  answer(status: number) {
    if (this.aborted) return;
    this.status = status;
    this.end(this.onload);
  }

  expire() {
    if (!this.aborted) this.end(this.ontimeout);
  }

  fail() {
    if (!this.aborted) this.end(this.onerror);
  }

  private end(handler: (() => void) | null) {
    this.ended = true;
    handler?.call(this);
    this.onloadend?.();
  }
}

/** Replaces the browser's XMLHttpRequest; call it in `beforeEach`. */
export function installFakeXhr(): void {
  FakeXhr.requests = [];
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
}
