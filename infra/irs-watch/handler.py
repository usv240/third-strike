"""The weekly IRS watch, on AWS Lambda. Amazon EventBridge Scheduler starts it every Monday at 13:17 UTC.

It runs pipeline/irs_watch.py (packaged beside this file): reads the posting dates of the three IRS files the site
uses, and when one is newer than the loaded release, downloads all three, rebuilds every Georgia group with
pipeline/build_seed.py and compares the counts with the live site. It also reads the posting dates of the four
national master files behind the other states. Then it signs the report with the site's AWS KMS key
(ECDSA P-256, SHA-256) and posts it to the site, which stores it only after the signature checks out.

Standard library only, plus boto3 from the Lambda runtime. Environment: SITE, SIGNING_KEY_ID.
"""
from __future__ import annotations

import base64
import email.utils
import hashlib
import json
import os
import subprocess
import sys
import urllib.request

import boto3

HERE = os.path.dirname(os.path.abspath(__file__))
UA = "third-strike-irs-watch-lambda (+https://github.com/usv240/third-strike)"
NATIONAL = [(f"EO Business Master File, region {i}", f"https://www.irs.gov/pub/irs-soi/eo{i}.csv") for i in (1, 2, 3, 4)]


def posted(url: str) -> str | None:
    req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        lm = r.headers.get("Last-Modified")
        return email.utils.parsedate_to_datetime(lm).date().isoformat() if lm else None


def handler(event, context):
    site = os.environ["SITE"]
    work = "/tmp/irs"
    out = "/tmp/watch.json"
    run = subprocess.run(
        [sys.executable, "-I", os.path.join(HERE, "pipeline", "irs_watch.py"), "--site", site, "--work", work, "--out", out],
        capture_output=True, text=True, timeout=840,
    )
    if not os.path.exists(out):
        print(json.dumps({"ev": "irs_watch_failed", "code": run.returncode, "stderr": run.stderr[-2000:]}))
        raise RuntimeError("irs_watch.py wrote no report")
    with open(out, encoding="utf-8") as f:
        report = json.load(f)
    report["gates_passed"] = run.returncode == 0
    report["national_files"] = []
    for name, url in NATIONAL:
        try:
            report["national_files"].append({"name": name, "url": url, "posted_on": posted(url)})
        except Exception as e:  # noqa: BLE001
            report["national_files"].append({"name": name, "url": url, "posted_on": None, "error": type(e).__name__})
    report["runner"] = {
        "name": "AWS Lambda " + (context.function_name if context else "local"),
        "region": os.environ.get("AWS_REGION", "us-east-1"),
        "schedule": "Amazon EventBridge Scheduler, cron(17 13 ? * MON *) UTC",
        "request_id": context.aws_request_id if context else None,
    }
    text = json.dumps(report, sort_keys=True, separators=(",", ":"))
    digest = hashlib.sha256(text.encode("utf-8")).digest()
    sig = boto3.client("kms").sign(KeyId=os.environ["SIGNING_KEY_ID"], Message=digest, MessageType="DIGEST", SigningAlgorithm="ECDSA_SHA_256")
    body = json.dumps({"report": text, "signature": base64.b64encode(sig["Signature"]).decode()}).encode()
    req = urllib.request.Request(f"{site}/api/app/irs-watch", data=body, method="POST",
                                 headers={"content-type": "application/json", "User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        stored = json.load(r)
    result = {"ev": "irs_watch_done", "checked_at": report["checked_at"], "newer": report["newer"],
              "rebuilt": bool(report.get("rebuild")), "gates_passed": report["gates_passed"], "stored": stored.get("stored")}
    print(json.dumps(result))
    return result
