import "server-only";
import { createHash } from "node:crypto";

/** A salted hash of the caller's address and today's date. No raw address is stored, and no hash links across days. */
export function visitorHash(req: Request): Buffer {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";
  const day = new Date().toISOString().slice(0, 10);
  return createHash("sha256").update(`${process.env.VISITOR_SALT ?? "third-strike"}|${day}|${ip}`).digest();
}
