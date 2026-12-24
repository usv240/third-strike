import { apiNotFound, preflight } from "@/lib/api";

// Every path under /api/v1 that no endpoint serves, and /api/v1 itself: a 404 in the API's one error shape, on every
// method, so a client that parses JSON never meets the site's HTML page here. The endpoints keep their own routes,
// since a named folder always wins over this one.

export const OPTIONS = preflight;
export { apiNotFound as GET, apiNotFound as POST, apiNotFound as PUT, apiNotFound as PATCH, apiNotFound as DELETE };
