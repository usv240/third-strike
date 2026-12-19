"use client";
import { usePathname } from "next/navigation";

/** The first stop for the keyboard. On the home page it leads straight to the group search, the one thing most visitors came for. */
export function SkipLink() {
  const path = usePathname();
  return (
    <>
      {path === "/" ? <a className="skip-link" href="#check-search">Skip to the group search</a> : null}
      <a className="skip-link" href="#main">Skip to content</a>
    </>
  );
}
