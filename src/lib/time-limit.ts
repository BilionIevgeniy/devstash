// Rejects when `work` takes longer than `ms`. It ends the wait, not the work:
// the query or the request behind it goes on until it settles on its own.
export async function withTimeLimit<T>(
  work: Promise<T>,
  ms: number,
): Promise<T> {
  const { promise: expired, reject } = Promise.withResolvers<never>();
  const timer = setTimeout(() => reject(new TimeLimitError()), ms);
  try {
    return await Promise.race([work, expired]);
  } finally {
    clearTimeout(timer);
  }
}

export class TimeLimitError extends Error {
  constructor() {
    super("No answer within the time limit");
    this.name = "TimeLimitError";
  }
}
