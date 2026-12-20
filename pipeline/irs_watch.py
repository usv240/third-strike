"""IRS watch: checks whether the IRS has posted newer files than the ones loaded on the live site.

Usage:
  python pipeline/irs_watch.py --site https://third-strike.amplify.app --work /tmp/irs --out watch.json

Steps:
  1. Reads the posting date (Last-Modified) of the three IRS files the pipeline uses.
  2. Reads the loaded release and the status counts from the site's public API.
  3. When any file is newer than the loaded one, downloads all three, records their SHA-256 hashes, rebuilds the
     full Georgia table with pipeline/build_seed.py and compares its status counts with the live ones.
  4. Writes one JSON file. The scheduled workflow (.github/workflows/irs-watch.yml) runs the rule tests as a gate and
     publishes the file, which the site's /status page reads. Loading a new build into production stays a reviewed step.

Only public files and the public demo key are used. The e-Postcard officer columns are never read (see build_seed.py).
"""
from __future__ import annotations

import argparse
import datetime as dt
import email.utils
import hashlib
import json
import os
import subprocess
import sys
import urllib.request
import zipfile

UA = "third-strike-irs-watch (+https://github.com/usv240/third-strike)"
FILES = [
    {"key": "bmf", "name": "EO Business Master File, Georgia", "url": "https://www.irs.gov/pub/irs-soi/eo_ga.csv", "file": "eo_ga.csv"},
    {"key": "epostcard", "name": "e-Postcard (Form 990-N) filings", "url": "https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip", "file": "data-download-epostcard.txt"},
    {"key": "revocation", "name": "Automatic revocation list", "url": "https://apps.irs.gov/pub/epostcard/data-download-revocation.zip", "file": "data-download-revocation.txt"},
]


def request(url: str, method: str = "GET", headers: dict | None = None):
    return urllib.request.urlopen(urllib.request.Request(url, method=method, headers={"User-Agent": UA, **(headers or {})}), timeout=300)


def posted(url: str) -> tuple[str | None, int | None]:
    with request(url, "HEAD") as r:
        lm = r.headers.get("Last-Modified")
        size = r.headers.get("Content-Length")
        day = email.utils.parsedate_to_datetime(lm).date().isoformat() if lm else None
        return day, int(size) if size else None


def api(site: str, path: str) -> dict:
    with request(f"{site}{path}", headers={"Authorization": "Bearer ts_demo_shared"}) as r:
        return json.load(r)


def download(url: str, dest: str) -> str:
    h = hashlib.sha256()
    with request(url) as r, open(dest, "wb") as f:
        while chunk := r.read(1 << 20):
            h.update(chunk)
            f.write(chunk)
    return h.hexdigest()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--force", action="store_true", help="rebuild even when no file is newer")
    ap.add_argument("--check-only", action="store_true", help="read posting dates and the live release, and download nothing")
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)

    release = api(a.site, "/api/v1/releases/latest")
    stats = api(a.site, "/api/v1/stats")
    loaded = {"bmf": release.get("bmf_date"), "epostcard": release.get("epostcard_date"), "revocation": release.get("revocation_date")}

    files = []
    for f in FILES:
        day, size = posted(f["url"])
        files.append({**{k: f[k] for k in ("key", "name", "url")}, "posted_on": day, "bytes": size, "loaded_on": loaded[f["key"]],
                      "newer": bool(day and loaded[f["key"]] and day > loaded[f["key"]])})
    newer = [f["key"] for f in files if f["newer"]]

    rebuild = None
    if (newer or a.force) and not a.check_only:
        for f, meta in zip(FILES, files):
            raw = os.path.join(a.work, os.path.basename(f["url"]))
            meta["sha256"] = download(f["url"], raw)
            if raw.endswith(".zip"):
                with zipfile.ZipFile(raw) as z:
                    inner = next(n for n in z.namelist() if n.endswith(".txt"))
                    with z.open(inner) as src, open(os.path.join(a.work, f["file"]), "wb") as dst:
                        dst.write(src.read())
        # The pipeline's "as of" is the master file's date: it decides which due dates passed after the file was cut.
        bmf = files[0]
        as_of = bmf["posted_on"] if bmf["newer"] else (bmf["loaded_on"] or bmf["posted_on"])
        counts_path = os.path.join(a.work, "counts.json")
        subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "build_seed.py"), "--data", a.work, "--as-of", as_of,
                        "--out", os.path.join(a.work, "georgia-full.sql"), "--full", "--counts-json", counts_path,
                        # Each file keeps its own posting date: a newer file's date when it was downloaded, the loaded one otherwise.
                        *[x for f in files for x in (f"--{f['key']}-date", (f["posted_on"] if f["newer"] else (f["loaded_on"] or f["posted_on"])))]],
                       check=True)
        with open(counts_path, encoding="utf-8") as cj:
            built = json.load(cj)
        live = stats.get("counts_by_status", {})
        keys = sorted(set(live) | set(built["by_status"]))
        rebuild = {
            "as_of": as_of,
            "rows": built["rows"],
            "live_rows": stats.get("total"),
            "by_status": built["by_status"],
            "change_vs_live": {k: built["by_status"].get(k, 0) - live.get(k, 0) for k in keys if built["by_status"].get(k, 0) != live.get(k, 0)},
            "sample_status": built["sample_status"],
            # Sanity gates: the table should not shrink or grow by more than 5%, and the made-up sample keeps its two missing years.
            "row_gate": abs(built["rows"] - (stats.get("total") or 0)) <= 0.05 * (stats.get("total") or 1),
            "sample_gate": built["sample_status"] == "two",
        }

    out = {
        "checked_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "site": a.site,
        "loaded_release": {"id": release.get("id"), "as_of": release.get("as_of")},
        "files": files,
        "newer": newer,
        "rebuild": rebuild,
    }
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    print(json.dumps(out, indent=2))
    if rebuild and not (rebuild["row_gate"] and rebuild["sample_gate"]):
        sys.exit("The rebuild failed a sanity gate; see the JSON above.")


if __name__ == "__main__":
    main()
