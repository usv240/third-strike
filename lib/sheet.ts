// Reads a spreadsheet on the visitor's device: CSV, tab-separated text, or the first sheet of an .xlsx file.
// The .xlsx reader uses the browser's own DecompressionStream, so no file leaves the device and no library is needed.

export type Sheet = { headers: string[]; rows: string[][] };

/** RFC 4180 CSV, or tab-separated when the first line has more tabs than commas. */
export function parseDelimited(text: string): Sheet {
  const clean = text.replace(/^﻿/, "");
  const first = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = (first.match(/\t/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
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
  return toSheet(out);
}

/** Pasted text: CSV or tabs when it looks like a table, else one group per line. */
export function parsePasted(text: string): Sheet {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { headers: [], rows: [] };
  const tabular = lines.filter((l) => l.includes("\t") || l.includes(",")).length >= Math.ceil(lines.length * 0.6);
  if (tabular) return parseDelimited(text);
  return { headers: ["Group"], rows: lines.map((l) => [l.trim()]) };
}

function toSheet(grid: string[][]): Sheet {
  if (!grid.length) return { headers: [], rows: [] };
  const width = Math.max(...grid.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => (r[i] ?? "").trim());
  const head = pad(grid[0]);
  const looksLikeHeader = head.some((h) => /name|group|org|club|city|town|ein|tax|school/i.test(h)) && !head.some((h) => /^\d{2}-?\d{7}$/.test(h));
  if (looksLikeHeader) return { headers: head.map((h, i) => h || `Column ${i + 1}`), rows: grid.slice(1).map(pad) };
  return { headers: head.map((_, i) => `Column ${i + 1}`), rows: grid.map(pad) };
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
export async function parseXlsx(buf: ArrayBuffer): Promise<Sheet> {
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
  return toSheet(grid.filter((r) => r.some((x) => String(x).trim() !== "")));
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
