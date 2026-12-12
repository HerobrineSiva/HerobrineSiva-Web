let requestQueue: Promise<unknown> = Promise.resolve();

export function enqueueVisitorAnalyticsRequest<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const run = async (): Promise<T> =>
    typeof navigator !== "undefined" && navigator.locks
      ? await navigator.locks.request("visitor-analytics", operation)
      : await operation();
  const result = requestQueue.then(run, run);
  requestQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
