#!/usr/bin/env python3
"""Rebuild data/snapshot.js from the Google Sheet values and bust its cache.

Usage:
    python3 scripts/build_data.py CAP_LISTING.json COUNTRY.json [CAP_MESSAGES.json]
    python3 scripts/build_data.py --messages CAP_MESSAGES.json

Each JSON file is a Sheets API "values" response ({"values": [[...], ...]}),
e.g. what the Google Sheets connector's get_values returns for
'Cap listing'!A1:Z, 'Country'!A1:Z and 'Cap messages'!A1:Z. Blank leading
columns/rows are fine: the page finds the header row by its "ID" cell
("Tag" for Cap messages). Cap messages go to data/messages.js, used by the
tarot page (tarot.html).
"""
import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_values(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    return data.get("values", data) if isinstance(data, dict) else data


def bump(page, name):
    """Point the page's <script src="data/NAME.js?v=..."> at a fresh version."""
    index = ROOT / page
    html = index.read_text(encoding="utf-8")
    html, n = re.subn(rf'data/{name}\.js\?v=[^"]*', f"data/{name}.js?v={int(time.time())}", html)
    if n != 1:
        sys.exit(f"{page}: {name}.js script tag not found")
    index.write_text(html, encoding="utf-8")


def build_messages(path):
    rows = load_values(path)
    header_idx = next(i for i, r in enumerate(rows) if any(c.strip() == "Tag" for c in r))
    header = rows[header_idx]
    first = next(i for i, c in enumerate(header) if c.strip())
    header = [c.strip() for c in header[first:]]
    tag = header.index("Tag")
    msgs = [[c.strip() for c in r[first:]] for r in rows[header_idx + 1:]
            if len(r) > first + tag and r[first + tag].strip()]
    out = ROOT / "data" / "messages.js"
    out.write_text(
        "// Lời đọc Tarot theo tag, đồng bộ từ tab \"Cap messages\" bằng scripts/build_data.py. Đừng sửa tay.\n"
        f"// Cập nhật: {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}\n"
        f"window.CAP_MESSAGES = {json.dumps({'header': header, 'rows': msgs}, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    bump("tarot.html", "messages")
    print(f"{len(msgs)} tag messages -> {out.relative_to(ROOT)}")


def main(cap_path, country_path):
    rows = load_values(cap_path)
    header_idx = next(i for i, r in enumerate(rows) if any(c.strip() == "ID" for c in r))
    header = rows[header_idx]
    first = next(i for i, c in enumerate(header) if c.strip())  # drop blank leading columns
    header = header[first:]
    # keep real caps only: rows with an ID, product or brand (skips pre-numbered blank rows)
    keep = [header.index(h) for h in ("ID", "Product", "Brand") if h in header]
    caps = [r[first:] for r in rows[header_idx + 1:]
            if any(i < len(r[first:]) and r[first:][i].strip() for i in keep)]

    codes = {}
    for r in load_values(country_path):
        for i in range(1, len(r)):
            name, code = r[i - 1].strip(), r[i].strip()
            if name and re.fullmatch(r"[A-Z]{2}", code):
                codes[name] = code
                break

    snapshot = {"header": header, "rows": caps, "countryCodes": codes}
    out = ROOT / "data" / "snapshot.js"
    out.write_text(
        "// Dữ liệu nắp, đồng bộ từ Google Sheet bằng scripts/build_data.py. Đừng sửa tay.\n"
        f"// Cập nhật: {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}\n"
        f"window.SNAPSHOT = {json.dumps(snapshot, ensure_ascii=False)};\n",
        encoding="utf-8",
    )

    bump("index.html", "snapshot")
    bump("tarot.html", "snapshot")

    print(f"{len(caps)} caps, {len(codes)} country codes -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == "--messages":
        build_messages(args[1])
    elif len(args) in (2, 3) and not args[0].startswith("-"):
        main(args[0], args[1])
        if len(args) == 3:
            build_messages(args[2])
    else:
        sys.exit(__doc__)
