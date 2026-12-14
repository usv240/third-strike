"use client";

import { usePathname } from "next/navigation";

/** Shows the EIN from the address, formatted, so the not-found page can name what was looked for. */
export function MissingEin() {
  const seg = (usePathname() ?? "").split("/").pop() ?? "";
  const digits = decodeURIComponent(seg).replace(/[^0-9]/g, "");
  if (digits.length !== 9) return <>that address</>;
  return <span className="tnum">EIN {digits.slice(0, 2)}-{digits.slice(2)}</span>;
}
