"""The weekly IRS watch, on AWS Lambda. Amazon EventBridge Scheduler starts it every Monday at 13:17 UTC.

It runs pipeline/irs_watch.py --national (packaged beside this file):
  - reads the posting dates of the three IRS files behind Georgia, and when one is newer than the loaded release,
    downloads all three, rebuilds every Georgia group with pipeline/build_seed.py and compares the counts with the site;
  - reads the posting dates of the four national master files behind the other states, and when one is newer than the
    date those states were loaded, downloads them, rebuilds every other state with pipeline/build_national.py (about
    0.95 GB of memory and 1 GB of /tmp), compares each state's count with the site and records the SHA-256 of every
    input and SQL part.
Then it signs the report with the site's AWS KMS key (ECDSA P-256, SHA-256) and posts it to the site, which stores it
only after the signature checks out. Loading a rebuild into production stays a reviewed step.

Invoke with {"force_national": true} to rebuild the other states even when no national file is newer.
Standard library only, plus boto3 from the Lambda runtime. Environment: SITE, SIGNING_KEY_ID.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import subprocess
import sys
import urllib.request

import boto3

HERE = os.path.dirname(os.path.abspath(__file__))
UA = "third-strike-irs-watch-lambda (+https://github.com/usv240/third-strike)"


def handler(event, context):
    site = os.environ["SITE"]
    work = "/tmp/irs"
    out = "/tmp/watch.json"
    force = bool((event or {}).get("force_national"))
    run = subprocess.run(
        [sys.executable, "-I", os.path.join(HERE, "pipeline", "irs_watch.py"), "--site", site, "--work", work, "--out", out, "--national",
         *(["--force-national"] if force else [])],
        capture_output=True, text=True, timeout=840,
    )
    if not os.path.exists(out):
        print(json.dumps({"ev": "irs_watch_failed", "code": run.returncode, "stderr": run.stderr[-2000:]}))
        raise RuntimeError("irs_watch.py wrote no report")
    with open(out, encoding="utf-8") as f:
        report = json.load(f)
    report["gates_passed"] = run.returncode == 0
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
              "rebuilt": bool(report.get("rebuild")), "national_newer": [f["key"] for f in report.get("national_files") or [] if f["newer"]],
              "national_rebuilt": bool(report.get("national_rebuild")), "national_seconds": (report.get("national_rebuild") or {}).get("seconds"),
              "gates_passed": report["gates_passed"], "stored": stored.get("stored")}
    print(json.dumps(result))
    return result
