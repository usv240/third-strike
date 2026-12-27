import { PathFinder } from "@/components/org/PathFinder";
import { reapply, type OrgLike } from "@/lib/explain";
import { longDate, todayET } from "@/lib/format";
import { recordFacts, SOURCES } from "@/lib/reinstatement";

/**
 * For a group the IRS has cancelled: which of the four IRS paths back fits it. The IRS record gives the 15 months and
 * whether it has been cancelled before; the person gives one or two answers; code picks the path. Shows nothing for
 * any other group. No model is used.
 */
export function ReinstatementPaths({ org }: { org: OrgLike }) {
  const facts = recordFacts(org, reapply(org), todayET());
  if (!facts) return null;
  const read = [SOURCES.paths, SOURCES.procedure, SOURCES.fee, SOURCES.timing];
  return (
    <section aria-labelledby="path-h" className="mt-16 no-print">
      <h2 id="path-h" className="text-2xl font-black tracking-tight">Find the path back</h2>
      <p className="mt-4 measure">
        The IRS sets out four ways to apply again. The IRS record and one or two answers pick the one that fits this group. Code
        works it out from the IRS page and Revenue Procedure 2014-11. No AI is used, and the answers stay on this device.
      </p>
      <p className="mt-4 measure t-small">
        From the IRS record:{" "}
        {facts.revokedOn ? <>the status ended on <span className="tnum">{longDate(facts.revokedOn)}</span>. </> : null}
        {facts.ends ? (
          facts.inside
            ? <>The 15 months to ask for backdating the shorter way run to <strong className="tnum">{longDate(facts.ends)}</strong>. </>
            : <>The 15 months to ask for backdating the shorter way ended on <span className="tnum">{longDate(facts.ends)}</span>. </>
        ) : null}
        {facts.times === null
          ? "The IRS files here do not say whether the group has been cancelled before. A group that has uses a request with a written reason."
          : facts.times > 1
            ? <>The group is on the IRS list of cancelled groups <span className="tnum">{facts.times}</span> times.</>
            : "This is its first time on the IRS list of cancelled groups."}
      </p>
      <PathFinder facts={facts} />
      <p className="mt-6 measure t-small muted">
        This is information from the IRS, with its sources. It is not advice, and the IRS decides each application. Sources:{" "}
        {read.map((s, i) => (
          <span key={s.url}>{i ? ", " : ""}<a href={s.url} rel="noopener">{s.label}</a></span>
        ))}
        . The IRS pages were read on December 25, 2026.
      </p>
    </section>
  );
}
