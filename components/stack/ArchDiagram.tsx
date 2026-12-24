/** The architecture as an accessible SVG, with a text version beside it. Flat fills, no lines at rest beyond the arrows. */
export function ArchDiagram({ groups }: { groups: string }) {
  const box = (x: number, y: number, w: number, h: number, title: string, sub: string, fill: string, ink = "#11152b") => (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={fill} />
      <text x={x + 16} y={y + 30} fontWeight={900} fontSize={18} fill={ink}>{title}</text>
      <text x={x + 16} y={y + 54} fontSize={14} fill={ink}>{sub}</text>
    </g>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number, label: string, lx: number, ly: number) => (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={3} markerEnd="url(#ah)" />
      <text x={lx} y={ly} fontSize={13} fill="currentColor">{label}</text>
    </g>
  );
  return (
    <figure className="arch" data-ui="">
      <svg viewBox="0 0 960 430" role="img" aria-labelledby="arch-t arch-d" className="arch-svg">
        <title id="arch-t">How Third Strike is built</title>
        <desc id="arch-d">A visitor&apos;s browser talks only to the Next.js site on Amplify Hosting. The site&apos;s server reads Amplify managed Postgres and calls Amazon Bedrock. A Python pipeline turns the IRS files into the database.</desc>
        <defs>
          <marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
          </marker>
        </defs>
        {box(20, 40, 220, 80, "Visitor", "Phone or computer browser", "#ffffff")}
        {box(340, 30, 300, 100, "Amplify Hosting", "Next.js 16: pages, search, API", "#0034eb", "#ffffff")}
        {box(740, 40, 200, 80, "Amazon Bedrock", "Nova 2 Lite, Claude Haiku", "#f5b6c8")}
        {box(340, 230, 300, 100, "Amplify managed Postgres", `${groups} groups, RLS on`, "#f6e36a")}
        {box(20, 240, 220, 80, "IRS public files", "Master file, forms, revocations", "#ffffff")}
        {box(740, 240, 200, 80, "Builder", "Amplify CLI and GitHub", "#ffffff")}
        {arrow(240, 80, 336, 80, "HTTPS", 262, 70)}
        {arrow(640, 80, 736, 80, "Converse", 655, 70)}
        {arrow(490, 130, 490, 226, "db-js, server only", 500, 185)}
        {arrow(240, 280, 336, 280, "pipeline", 258, 270)}
        {arrow(740, 280, 644, 280, "deploy", 668, 270)}
        <text x={20} y={400} fontSize={14} fill="currentColor">Every table is closed to the browser. The site&apos;s server is the only door to the data.</text>
      </svg>
      <figcaption className="sr-only">
        Text version: the browser calls the Next.js site on Amplify Hosting over HTTPS. The site&apos;s server reads Amplify managed
        Postgres through db-js and calls Amazon Bedrock for the second opinion. A Python pipeline turns the IRS public files into
        the database. The builder deploys with the Amplify CLI. Code and sealed releases live on GitHub, which tests the live site on every push.
      </figcaption>
    </figure>
  );
}
