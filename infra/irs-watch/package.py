"""Packages the IRS watch Lambda: handler.py plus the four pipeline files it runs, into one zip.

  python -I infra/irs-watch/package.py <out.zip>
"""
import os
import sys
import zipfile

root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED) as z:
    z.write(os.path.join(root, "infra", "irs-watch", "handler.py"), "handler.py")
    for f in ("irs_watch.py", "build_seed.py", "build_national.py", "rules.py"):
        z.write(os.path.join(root, "pipeline", f), f"pipeline/{f}")
print(sys.argv[1], os.path.getsize(sys.argv[1]))
