import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/search/SearchBox";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="wrap py-16 lg:py-24">
      <h1 className="t-head max-w-[16ch]">This page is somewhere else</h1>
      <p className="t-lead mt-6 measure">
        The address may have a typo, or the page may have moved. Search for a group here, or start from the{" "}
        <Link href="/">home page</Link>.
      </p>
      <div className="mt-10"><SearchBox /></div>
    </section>
  );
}
