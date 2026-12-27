import { logger } from "@/lib/observability/logger";

/** The parts loaded on their own: a closed set, since the log names them. */
export type LazyPartName = "createForm" | "markdownPreview" | "palette";

export interface PartLoader<T> {
  /** The part; everybody who asks while it loads shares one request. */
  load: () => Promise<T>;
  /** The part when it is here already, without a promise to wait for. */
  getLoaded: () => T | null;
}

// Loads a part of the app that is a chunk of its own. A failed load is
// forgotten, so the next `load` asks the network again: React.lazy (and so
// next/dynamic) would hand out the first failure until a reload. The failure is
// reported here, since no error boundary sees it.
export function createPartLoader<T>(
  name: LazyPartName,
  importPart: () => Promise<T>,
): PartLoader<T> {
  let promise: Promise<T> | null = null;
  let loaded: { part: T } | null = null;

  return {
    load() {
      promise ??= importPart().then(
        (part) => {
          loaded = { part };
          return part;
        },
        (error: unknown) => {
          promise = null;
          void logger.error(`The lazy part ${name} did not load`, { error });
          throw error;
        },
      );
      return promise;
    },
    getLoaded: () => loaded?.part ?? null,
  };
}
