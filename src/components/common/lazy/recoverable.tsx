import { useEffect, useState, type ComponentType, type ReactNode } from "react";

import {
  createPartLoader,
  type LazyPartName,
  type PartLoader,
} from "@/components/common/lazy/part-loader";

export interface RecoveryFrameProps<Props> {
  /** The props of the part that is missing. */
  partProps: Props;
  /** The part once it is here. The frame draws it, and may stay around it. */
  part: ReactNode;
  /** The last attempt failed; false while one runs. */
  hasFailed: boolean;
  onRetry: () => void;
}

interface RecoveringPartProps<Props> {
  loader: PartLoader<ComponentType<Props>>;
  Frame: ComponentType<RecoveryFrameProps<Props>>;
  isNeeded: boolean;
  partProps: Props;
}

// Stands in for a part whose chunk failed. It asks again each time the part is
// needed, so a failure of an hour ago is never shown as today's.
function RecoveringPart<Props extends object>({
  loader,
  Frame,
  isNeeded,
  partProps,
}: RecoveringPartProps<Props>) {
  const [Part, setPart] = useState(() => loader.getLoaded());
  const [hasFailed, setHasFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [wasNeeded, setWasNeeded] = useState(isNeeded);

  // A new need starts without the last failure. It is not cleared when the
  // need ends: a dialog on its way out keeps what it says.
  if (isNeeded !== wasNeeded) {
    setWasNeeded(isNeeded);
    if (isNeeded) setHasFailed(false);
  }

  function retry() {
    setHasFailed(false);
    setAttempt((current) => current + 1);
  }

  useEffect(() => {
    if (!isNeeded || Part) return;
    let isCurrent = true;
    loader.load().then(
      (loaded) => {
        if (isCurrent) setPart(() => loaded);
      },
      () => {
        if (isCurrent) setHasFailed(true);
      },
    );
    return () => {
      isCurrent = false;
    };
  }, [loader, isNeeded, Part, attempt]);

  return (
    <Frame
      partProps={partProps}
      part={Part ? <Part {...partProps} /> : null}
      hasFailed={hasFailed}
      onRetry={retry}
    />
  );
}

/**
 * The loader of a `dynamic()` that never throws its chunk's failure at the
 * page: `dynamic(recoverable("part", () => import("…").then((mod) => mod.Part), Frame))`.
 * A failed chunk becomes `Frame`, in the part's own place, and the part is
 * loaded anew when it is needed (`isNeeded`, always by default). The `import()`
 * is written inside the `dynamic()` call, where Next looks for it to preload
 * the chunk of a server-rendered part.
 */
export function recoverable<Props extends object>(
  name: LazyPartName,
  importPart: () => Promise<ComponentType<Props>>,
  Frame: ComponentType<RecoveryFrameProps<Props>>,
  isNeeded: (props: Props) => boolean = () => true,
): () => Promise<ComponentType<Props>> {
  const loader = createPartLoader(name, importPart);

  function Recovering(props: Props) {
    return (
      <RecoveringPart
        loader={loader}
        Frame={Frame}
        isNeeded={isNeeded(props)}
        partProps={props}
      />
    );
  }

  return () => loader.load().catch(() => Recovering);
}
