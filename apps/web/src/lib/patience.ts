/** Longer than a slow answer takes, and short enough to try again while a guest waits. */
export const patienceMs = 10_000

/** Whether nothing came back within that time. Asking again by itself would only wait longer. */
export const isTimeout = (error: unknown) =>
  error instanceof DOMException && error.name === 'TimeoutError'
