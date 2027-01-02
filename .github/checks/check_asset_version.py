#!/usr/bin/env python3
"""Make sure visitors get the current assets after a deploy.

The site has no build step, and the CDN in front of it keeps /assets files for
hours. So index.html loads each asset with a version: /assets/app.js?v=<value>.
The value is a hash of the asset files. When an asset changes, the value must
change too, or visitors can get new HTML with an old script.

  python3 .github/checks/check_asset_version.py           # check (CI)
  python3 .github/checks/check_asset_version.py --write   # set the value
"""
import hashlib
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
ASSETS = [
    "assets/styles.css", "assets/data.js", "assets/segments.js", "assets/app.js",
    "assets/map-preview.webp", "assets/map-preview.png",
]
PAGE = ROOT / "index.html"


def expected():
    h = hashlib.sha256()
    for rel in ASSETS:
        h.update((ROOT / rel).read_bytes())
    return h.hexdigest()[:10]


def pattern(rel):
    return re.compile(r'(["\'])/' + re.escape(rel) + r'(?:\?v=([0-9a-zA-Z]*))?\1')


def main():
    want = expected()
    html = PAGE.read_text(encoding="utf-8")
    bad = []
    for rel in ASSETS:
        found = pattern(rel).findall(html)
        if not found:
            bad.append("%s: no reference found in index.html" % rel)
        for _quote, have in found:
            if have != want:
                bad.append("%s: version is '%s', must be '%s'" % (rel, have, want))
    if "--write" in sys.argv:
        for rel in ASSETS:
            html = pattern(rel).sub(lambda m: "%s/%s?v=%s%s" % (m.group(1), rel, want, m.group(1)), html)
        PAGE.write_text(html, encoding="utf-8")
        print("index.html: asset version set to %s" % want)
        return 0
    if bad:
        print("\n".join(bad))
        print("Run: python3 .github/checks/check_asset_version.py --write")
        return 1
    print("asset version is current (%s)" % want)
    return 0


if __name__ == "__main__":
    sys.exit(main())
