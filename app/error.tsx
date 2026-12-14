"use client";

import Link from "next/link";

/** Shown when a page could not read the data, for example while the database wakes up. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="wrap py-16 lg:py-24">
      <h1 className="t-head max-w-[16ch]">One moment, the data is waking up</h1>
      <p className="t-lead mt-6 measure">
        This page reads the IRS data live, and the database takes a few seconds to start after a quiet spell. Try again in
        a moment.
      </p>
      <div className="mt-8 flex flex-wrap gap-4 items-center">
        <button type="button" className="btn btn-primary" onClick={() => reset()}>Try again</button>
        <Link href="/status">See the live status</Link>
      </div>
    </section>
  );
}
