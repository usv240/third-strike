// Reads a spreadsheet on the visitor's device: CSV, tab-separated text, or the first sheet of an .xlsx file.
// The .xlsx reader uses the browser's own DecompressionStream, so no file leaves the device and no library is needed.

/** `headerRow` says whether the first row of the source was used as the column headings. */
export type Sheet = { headers: string[]; rows: string[][]; headerRow?: boolean };

/** How the first row is read: "auto" decides from its words; "headings" and "group" are the visitor's own choice. */
export type FirstRow = "auto" | "headings" | "group";

/** RFC 4180 CSV, or tab-separated when the first line has more tabs than commas. */
export function parseDelimited(text: string, firstRow: FirstRow = "auto"): Sheet {
  return toSheet(readGrid(text), firstRow);
}

/** The cells of delimited text, row by row, with empty rows left out. `forced` names the separator when the caller knows it. */
function readGrid(text: string, forced?: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const first = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = forced ?? ((first.match(/\t/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",");
  const out: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let openedAt = 0;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === "") { quoted = true; openedAt = out.length + 1; }
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((v) => v.trim() !== "")) out.push(row);
      row = [];
    } else cell += c;
  }
  // A quote mark that never closes swallows every row after it into one cell, so say so rather than show one long row.
  if (quoted) throw new Error(`Line ${openedAt} of this file opens a quote mark that never closes, so the rows after it ran together. Closing that quote, or saving the file again as CSV, fixes it.`);
  row.push(cell);
  if (row.some((v) => v.trim() !== "")) out.push(row);
  return out;
}

/**
 * Pasted text. A first line made only of column words ("Name, City") is a heading row and the rest is a table under
 * it. Any other paste is read one group per line, so lines of different shapes can sit in one list:
 *   Lakeside High Band Boosters, Lakeside     a name, then its city
 *   Oak Grove Elementary PTA                  a name on its own
 *   00-1234567                                an EIN on its own
 */
export function parsePasted(text: string, firstRow: FirstRow = "auto"): Sheet {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { headers: [], rows: [] };
  const having = (ch: string) => lines.filter((l) => l.includes(ch)).length;
  const sep = having("\t") > 0 && having("\t") >= having(",") ? "\t" : having(",") > 0 ? "," : having(";") > 0 ? ";" : ",";
  let grid: string[][];
  try {
    grid = readGrid(lines.join("\n"), sep);
  } catch {
    // A quote mark that never closes, in a list typed by hand: each line is read as it stands.
    grid = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, "")));
  }
  grid = grid.map((r) => r.map((c) => c.trim()));
  // A heading row with nothing under it is not a list, so a lone line is always read as a group.
  const headings = firstRow === "headings" || (firstRow === "auto" && grid.length > 1 && isHeadingRow(grid[0]));
  return headings ? toSheet(grid, "headings") : readLines(grid);
}

// The words a heading row is made of, after case and punctuation are set aside ("Tax ID #" reads as "tax id").
// A first row counts as headings only when every filled cell is one of these, so a group's own name ("Lassiter High
// School Band Boosters", "Oak Grove Garden Club") or a city is never taken for a heading. "ID" on its own is left out:
// it is also Idaho.
const COLUMN_WORDS = new Set([
  "name", "names", "group", "groups", "group name", "name of group", "organization", "organisation", "organization name",
  "organisation name", "org", "org name", "legal name", "club", "club name", "unit", "unit name", "league", "league name",
  "team", "team name", "chapter", "chapter name", "school", "school name", "pta", "pto", "ptsa", "pta name", "pto name",
  "ptsa name", "booster club", "booster club name", "nonprofit", "nonprofit name", "charity", "charity name",
  "association", "association name",
  "city", "town", "city town", "city or town", "state", "st", "state code", "zip", "zip code", "zipcode", "zip5",
  "postal code", "county", "district", "school district", "address", "street", "street address", "mailing address",
  "ein", "fein", "ein number", "tax id", "taxid", "tax id number", "tin", "federal tax id", "federal id", "federal ein",
  "employer id", "employer id number", "employer identification number", "irs number", "code",
  "contact", "contact name", "contact person", "treasurer", "treasurer name", "president", "president name", "officer",
  "principal", "email", "e mail", "email address", "contact email", "treasurer email", "president email", "phone",
  "phone number", "telephone", "contact phone", "website", "web site", "url", "notes", "note", "comments", "comment",
  "status", "type", "kind", "category", "tax year", "fiscal year",
]);

const EIN_CELL = /^\d{2}-?\d{7}$/;

function isHeadingRow(cells: string[]): boolean {
  const filled = cells.map((c) => c.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).filter(Boolean);
  return filled.length > 0 && filled.every((c) => COLUMN_WORDS.has(c));
}

/**
 * The first row of an uploaded file. A spreadsheet nearly always has a heading row, and it often carries a column of
 * the office's own ("Dues paid 2026"), so here two column words are enough when no cell is an EIN. One column word
 * beside another cell ("Booster Club, Marietta") stays a group.
 */
function isFileHeadingRow(cells: string[]): boolean {
  if (isHeadingRow(cells)) return true;
  if (cells.some((c) => EIN_CELL.test(c.trim()))) return false;
  const filled = cells.map((c) => c.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()).filter(Boolean);
  return filled.filter((c) => COLUMN_WORDS.has(c)).length >= 2;
}

const STATE_CODES = new Set(
  "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AS MP".split(" "),
);
/** "Lakeside Band Boosters, Inc": the word after the comma belongs to the name, not to a city. */
const NAME_ENDING = /^(inc|incorporated|corp|corporation|llc|ltd)\.?$/i;

/**
 * A paste with no heading row, read line by line. In each line a cell of nine digits (or NN-NNNNNNN) is the EIN, the
 * first other cell is the name, the cell after it is the city and a two-letter cell after that is the state. A state
 * code straight after the name ("Oak Hill PTA, TX") is the state. Anything further is kept in an "Other" column, so
 * nothing typed is dropped. Only the columns some line uses are returned.
 */
function readLines(grid: string[][]): Sheet {
  const read = grid
    .map((cells) => {
      const filled = cells.filter(Boolean);
      const at = filled.findIndex((c) => EIN_CELL.test(c));
      const rest = filled.filter((_, i) => i !== at);
      let name = rest.shift() ?? "";
      while (rest.length && NAME_ENDING.test(rest[0])) name += ` ${rest.shift()}`;
      let city = "";
      let state = "";
      if (rest.length && STATE_CODES.has(rest[0].toUpperCase())) state = rest.shift()!;
      else {
        city = rest.shift() ?? "";
        if (rest.length && /^[A-Za-z]{2}$/.test(rest[0])) state = rest.shift()!;
      }
      return { name, city, state, ein: at >= 0 ? filled[at] : "", other: rest.join(", ") };
    })
    .filter((r) => r.name || r.ein);
  const cols = (
    [["Group", "name"], ["City", "city"], ["State", "state"], ["EIN", "ein"], ["Other", "other"]] as const
  ).filter(([, key]) => read.some((r) => r[key]));
  return { headers: cols.map(([label]) => label), rows: read.map((r) => cols.map(([, key]) => r[key])), headerRow: false };
}

function toSheet(grid: string[][], firstRow: FirstRow = "auto"): Sheet {
  if (!grid.length) return { headers: [], rows: [] };
  const width = Math.max(...grid.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => (r[i] ?? "").trim());
  const head = pad(grid[0]);
  if (firstRow === "headings" || (firstRow === "auto" && isFileHeadingRow(head))) {
    return { headers: head.map((h, i) => h || `Column ${i + 1}`), rows: grid.slice(1).map(pad), headerRow: true };
  }
  return { headers: head.map((_, i) => `Column ${i + 1}`), rows: grid.map(pad), headerRow: false };
}

async function inflate(data: Uint8Array): Promise<string> {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds);
  return new Response(stream).text();
}

/** Reads the zip's central directory and returns the named entries as text. */
async function unzip(buf: ArrayBuffer, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  let eocd = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("This file is not a readable .xlsx file.");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const out = new Map<string, string>();
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    if (wanted(name)) {
      const lNameLen = v.getUint16(local + 26, true);
      const lExtraLen = v.getUint16(local + 28, true);
      const start = local + 30 + lNameLen + lExtraLen;
      const data = bytes.subarray(start, start + size);
      out.set(name, method === 0 ? dec.decode(data) : await inflate(data));
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

function colIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** First worksheet of an .xlsx file, with shared strings and inline strings resolved. */
export async function parseXlsx(buf: ArrayBuffer, firstRow: FirstRow = "auto"): Promise<Sheet> {
  const files = await unzip(buf, (n) => n === "xl/sharedStrings.xml" || /^xl\/worksheets\/sheet1\.xml$/.test(n));
  const sheetXml = files.get("xl/worksheets/sheet1.xml");
  if (!sheetXml) throw new Error("This workbook has no first sheet to read.");
  const parser = new DOMParser();
  const shared: string[] = [];
  const ss = files.get("xl/sharedStrings.xml");
  if (ss) {
    const doc = parser.parseFromString(ss, "application/xml");
    for (const si of Array.from(doc.getElementsByTagName("si"))) {
      shared.push(Array.from(si.getElementsByTagName("t")).map((t) => t.textContent ?? "").join(""));
    }
  }
  const doc = parser.parseFromString(sheetXml, "application/xml");
  const grid: string[][] = [];
  for (const r of Array.from(doc.getElementsByTagName("row"))) {
    const row: string[] = [];
    for (const c of Array.from(r.getElementsByTagName("c"))) {
      const idx = colIndex(c.getAttribute("r") ?? "A1");
      const t = c.getAttribute("t");
      let val = "";
      if (t === "s") val = shared[Number(c.getElementsByTagName("v")[0]?.textContent ?? -1)] ?? "";
      else if (t === "inlineStr") val = Array.from(c.getElementsByTagName("t")).map((x) => x.textContent ?? "").join("");
      else val = c.getElementsByTagName("v")[0]?.textContent ?? "";
      row[idx] = val;
    }
    grid.push(Array.from(row, (x) => x ?? ""));
    if (grid.length > 5001) break;
  }
  return toSheet(grid.filter((r) => r.some((x) => String(x).trim() !== "")), firstRow);
}

export type Mapping = { name: number | null; city: number | null; state?: number | null; ein: number | null };

/** Guesses which columns hold the name, city and EIN, from the headers and the first rows. */
export function guessMapping(s: Sheet): Mapping {
  const find = (re: RegExp) => {
    const i = s.headers.findIndex((h) => re.test(h));
    return i >= 0 ? i : null;
  };
  let ein = find(/\bein\b|tax ?id|fein|employer/i);
  if (ein === null) {
    const i = s.headers.findIndex((_, c) => {
      const vals = s.rows.slice(0, 10).map((r) => r[c]).filter(Boolean);
      return vals.length > 0 && vals.filter((v) => /^\d{2}-?\d{7}$/.test(v.trim())).length >= vals.length * 0.6;
    });
    ein = i >= 0 ? i : null;
  }
  const city = find(/city|town/i);
  const state = find(/^\s*(state|st)\s*$/i);
  let name = find(/name|group|organi[sz]ation|club|unit|league|school|pta|booster/i);
  if (name === null || name === ein || name === city || name === state) {
    const i = s.headers.findIndex((_, c) => c !== ein && c !== city && c !== state);
    name = i >= 0 ? i : null;
  }
  return { name, city, state, ein };
}

export function toCsv(rows: string[][]): string {
  // A cell that opens with =, +, @, or a minus sign before anything but a number, would run as a formula
  // when the file is opened in a spreadsheet. A leading apostrophe makes it plain text there.
  const plain = (v: string) => (/^[=+@\t\r]/.test(v) || /^-(?![\d.]+$)/.test(v) ? `'${v}` : v);
  const q = (v: string) => (/[",\n\r]/.test(v) || /^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return rows.map((r) => r.map((v) => q(plain(v ?? ""))).join(",")).join("\r\n") + "\r\n";
}

// ---- Sending a list's rows for checking

/** What one request for a batch of rows came back as: its results, a refusal of the whole request (the managed
 *  firewall's 403, which arrives before the site sees anything), or a reason to stop the run. */
export type Sent<T> = { kind: "ok"; results: T[] } | { kind: "refused" } | { kind: "stop"; message: string };
export type Stop = { firewall: true } | { firewall: false; message: string };

/**
 * Sends one batch of rows and, when the firewall refuses the whole request, narrows it by halves down to single rows,
 * so only the row or rows it turned away are marked and every other row is still checked. Each row reaches the site in
 * exactly one accepted request, so a refused batch costs nothing against the daily allowance for names.
 *
 * A firewall can also refuse every request from a connection for a while. Narrowing would then mark good rows, so a
 * plain request is tried first, and again before any single row is marked; when that is refused too, the run stops
 * with `{ firewall: true }` and nothing is marked. A network failure is thrown by `send` and left to the caller.
 */
export async function sendNarrowing<T>(
  at: number[],
  io: {
    send: (at: number[]) => Promise<Sent<T>>;
    plainGetsThrough: () => Promise<boolean>;
    onResults: (at: number[], results: T[]) => void;
    onRefused: (row: number) => void;
  },
  whole = true,
): Promise<Stop | null> {
  if (!at.length) return null;
  const out = await io.send(at);
  if (out.kind === "ok") {
    io.onResults(at, out.results);
    return null;
  }
  if (out.kind === "stop") return { firewall: false, message: out.message };
  if ((whole || at.length === 1) && !(await io.plainGetsThrough())) return { firewall: true };
  if (at.length === 1) {
    io.onRefused(at[0]);
    return null;
  }
  const mid = Math.ceil(at.length / 2);
  return (await sendNarrowing(at.slice(0, mid), io, false)) ?? (await sendNarrowing(at.slice(mid), io, false));
}
