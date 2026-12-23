"use client";

import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";

// Shows the tour only on /org/sample?tour=1. Read in the browser, so the group page itself has no query to depend on
// and the Amplify edge can keep one copy of it for everyone.
export function TourGate({ children }: { children: ReactNode }) {
  return useSearchParams().get("tour") === "1" ? <>{children}</> : null;
}
