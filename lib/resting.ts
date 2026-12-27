// A "resting" answer (HTTP 503) means the database could not take the request this moment: every connection was in
// use, or a query ran past its limit. Both pass within seconds, so the answer says when to come back, in the standard
// header, and is never kept by a cache.
export const RETRY_AFTER_SECONDS = 2;
export const RESTING_HEADERS = { "retry-after": String(RETRY_AFTER_SECONDS), "cache-control": "no-store" } as const;
