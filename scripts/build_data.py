#!/usr/bin/env python3
"""Rebuild data/snapshot.js from the Google Sheet values and bust its cache.

Usage:
    python3 scripts/build_data.py CAP_LISTING.json COUNTRY.json

Each JSON file is a Sheets API "values" response ({"values": [[...], ...]}),
e.g. what the Google Sheets connector's get_values returns for
'Cap listing'!A1:Z and 'Country'!A1:Z. Blank leading columns/rows are fine:
the page finds the header row by its "ID" cell.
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

    index = ROOT / "index.html"
    html = index.read_text(encoding="utf-8")
    html, n = re.subn(r'data/snapshot\.js\?v=[^"]*', f"data/snapshot.js?v={int(time.time())}", html)
    if n != 1:
        sys.exit("index.html: snapshot.js script tag not found")
    index.write_text(html, encoding="utf-8")

    print(f"{len(caps)} caps, {len(codes)} country codes -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
