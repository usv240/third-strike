"""IRS watch: checks whether the IRS has posted newer files than the ones loaded on the live site.

Usage:
  python pipeline/irs_watch.py --site https://third-strike.amplify.app --work /tmp/irs --out watch.json

Steps:
  1. Reads the posting date (Last-Modified) of the three IRS files the pipeline uses.
  2. Reads the loaded release and the status counts from the site's public API.
  3. When any file is newer than the loaded one, downloads all three, records their SHA-256 hashes, rebuilds the
     full Georgia table with pipeline/build_seed.py and compares its status counts with the live ones.
  4. With --national, also reads the posting dates of the four national master files behind the other states and
     compares them with the date those states were loaded (the site's /api/v1/coverage). When one is newer, downloads
     them, rebuilds every other state with pipeline/build_national.py, compares each state's count with the live one,
     and records the SHA-256 of every input and every SQL part, so the reviewed load is bytes anyone can rebuild.
  5. Writes one JSON file. The scheduled workflow (.github/workflows/irs-watch.yml) runs the rule tests as a gate and
     publishes the file, which the site's /status page reads; the Lambda in infra/irs-watch signs it and posts it.
     Loading a new build into production stays a reviewed step.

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
import time
import urllib.error
import urllib.request
import zipfile

UA = "third-strike-irs-watch (+https://github.com/usv240/third-strike)"
FILES = [
    {"key": "bmf", "name": "EO Business Master File, Georgia", "url": "https://www.irs.gov/pub/irs-soi/eo_ga.csv", "file": "eo_ga.csv"},
    {"key": "epostcard", "name": "e-Postcard (Form 990-N) filings", "url": "https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip", "file": "data-download-epostcard.txt"},
    {"key": "revocation", "name": "Automatic revocation list", "url": "https://apps.irs.gov/pub/epostcard/data-download-revocation.zip", "file": "data-download-revocation.txt"},
]

NATIONAL = [{"key": f"eo{i}", "name": f"EO Business Master File, region {i}", "url": f"https://www.irs.gov/pub/irs-soi/eo{i}.csv",
             "file": f"eo{i}.csv"} for i in (1, 2, 3, 4)]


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


def compare_national(built: dict, cov: dict | None) -> dict:
    """The national rebuild against the live load: per-state counts and the gates a reviewed load needs."""
    live = {r["state"]: r["groups"] for r in (cov or {}).get("states", []) if r.get("scope") == "part"}
    mine = {r["state"]: r["groups"] for r in built["by_state"]}
    live_total = sum(live.values())
    change = {st: mine.get(st, 0) - live.get(st, 0) for st in sorted(set(live) | set(mine)) if mine.get(st, 0) != live.get(st, 0)}
    check = built.get("georgia_check") or {}
    return {
        "groups": built["groups"],
        "live_groups": live_total if live else None,
        "states": len(mine),
        "live_states": len(live) if live else None,
        "by_status": built["by_status"],
        "change_by_state": change,
        "gone_states": sorted(set(live) - set(mine)),
        # Gates: the regional files carry exactly the Georgia rows of eo_ga.csv, the total stays within 5% of the live
        # load, and no state that is loaded today drops out of the build.
        "georgia_gate": bool(check.get("same")),
        "total_gate": bool(live) and abs(built["groups"] - live_total) <= 0.05 * live_total,
        "state_gate": bool(live) and not (set(live) - set(mine)),
    }


def national_passed(n: dict | None) -> bool:
    return not n or (n["georgia_gate"] and n["total_gate"] and n["state_gate"])


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", required=True)
    ap.add_argument("--work", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--force", action="store_true", help="rebuild even when no file is newer")
    ap.add_argument("--check-only", action="store_true", help="read posting dates and the live release, and download nothing")
    ap.add_argument("--national", action="store_true", help="also watch the four national files, and rebuild the other states when one is newer")
    ap.add_argument("--force-national", action="store_true", help="rebuild the other states even when no national file is newer")
    ap.add_argument("--reuse", action="store_true", help="use files already in --work instead of downloading them again (for tests)")
    a = ap.parse_args()
    os.makedirs(a.work, exist_ok=True)
    got: dict[str, str] = {}

    def get(f: dict) -> str:
        """Downloads one IRS file into --work once per run (unzipping the lists), and returns the SHA-256 of what came."""
        if f["key"] in got:
            return got[f["key"]]
        raw = os.path.join(a.work, os.path.basename(f["url"]))
        if a.reuse and os.path.exists(raw):
            h = hashlib.sha256()
            with open(raw, "rb") as src:
                while chunk := src.read(1 << 20):
                    h.update(chunk)
            got[f["key"]] = h.hexdigest()
        else:
            got[f["key"]] = download(f["url"], raw)
        if raw.endswith(".zip"):
            with zipfile.ZipFile(raw) as z:
                inner = next(n for n in z.namelist() if n.endswith(".txt"))
                with z.open(inner) as src, open(os.path.join(a.work, f["file"]), "wb") as dst:
                    while chunk := src.read(1 << 20):
                        dst.write(chunk)
            if not a.reuse:
                os.remove(raw)  # keeps the Lambda's /tmp to the unzipped lists
        return got[f["key"]]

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
            meta["sha256"] = get(f)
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

    national_files, national_rebuild = None, None
    if a.national:
        try:
            cov = api(a.site, "/api/v1/coverage")
        except urllib.error.HTTPError:
            cov = None
        part_as_of = (cov or {}).get("part_as_of")
        national_files = []
        for f in NATIONAL:
            try:
                day, size = posted(f["url"])
                national_files.append({**{k: f[k] for k in ("key", "name", "url")}, "posted_on": day, "bytes": size, "loaded_on": part_as_of,
                                       "newer": bool(day and part_as_of and day > part_as_of)})
            except Exception as e:  # noqa: BLE001
                national_files.append({**{k: f[k] for k in ("key", "name", "url")}, "posted_on": None, "loaded_on": part_as_of, "newer": False,
                                       "error": type(e).__name__})
        if (any(f["newer"] for f in national_files) or a.force_national) and not a.check_only:
            t0 = time.monotonic()
            inputs = {f["key"]: get(f) for f in NATIONAL + FILES}
            for f in national_files:
                f["sha256"] = inputs[f["key"]]
            dates = [f["posted_on"] for f in national_files if f["posted_on"]]
            # As for Georgia: the "as of" is the master files' date, the newest of the four when one is newer.
            as_of = max(dates) if any(f["newer"] for f in national_files) else (part_as_of or max(dates))
            today = dt.datetime.now(dt.timezone.utc).date().isoformat()
            counts_path = os.path.join(a.work, "national-counts.json")
            subprocess.run([sys.executable, os.path.join(os.path.dirname(__file__), "build_national.py"), "--bmf", a.work, "--data", a.work,
                            "--as-of", as_of, "--today", today, "--out", os.path.join(a.work, "national"), "--counts-json", counts_path,
                            "--georgia", os.path.join(a.work, "eo_ga.csv")], check=True, stdout=subprocess.DEVNULL)
            with open(counts_path, encoding="utf-8") as cj:
                built = json.load(cj)
            parts = []
            for part in built["parts"]:
                with open(os.path.join(a.work, "national", part["file"]), "rb") as pf:
                    parts.append({**part, "sha256": hashlib.sha256(pf.read()).hexdigest()})
            national_rebuild = {
                "as_of": as_of, "today": today, **compare_national(built, cov), "parts": parts,
                "inputs": [{"key": k, "sha256": v} for k, v in inputs.items()],
                "rebuild_with": f"python -I pipeline/build_national.py --as-of {as_of} --today {today} --georgia eo_ga.csv",
                "seconds": round(time.monotonic() - t0, 1),
            }

    out = {
        "checked_at": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(),
        "site": a.site,
        "loaded_release": {"id": release.get("id"), "as_of": release.get("as_of")},
        "files": files,
        "newer": newer,
        "rebuild": rebuild,
    }
    if national_files is not None:
        out["national_files"] = national_files
        out["national_rebuild"] = national_rebuild
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    print(json.dumps(out, indent=2))
    if rebuild and not (rebuild["row_gate"] and rebuild["sample_gate"]):
        sys.exit("The rebuild failed a sanity gate; see the JSON above.")
    if not national_passed(national_rebuild):
        sys.exit("The national rebuild failed a sanity gate; see the JSON above.")


if __name__ == "__main__":
    main()
