#!/usr/bin/env python3
"""Rebuild data/snapshot.js from the Google Sheet values and bust its cache.

Usage:
    python3 scripts/build_data.py CAP_LISTING.json COUNTRY.json [CAP_MESSAGES.json [CAP_READINGS.json]]
    python3 scripts/build_data.py --messages CAP_MESSAGES.json
    python3 scripts/build_data.py --readings CAP_READINGS.json
    python3 scripts/build_data.py --missing CAP_LISTING.json CAP_READINGS.json

Each JSON file is a Sheets API "values" response ({"values": [[...], ...]}),
e.g. what the Google Sheets connector's get_values returns for
'Cap listing'!A1:Z, 'Country'!A1:Z and 'Cap messages'!A1:Z. Blank leading
columns/rows are fine: the page finds the header row by its "ID" cell
("Tag" for Cap messages). Cap messages go to data/messages.js, used by the
tarot page (pop-a-cap.html). Cap readings ('Cap readings'!A1:N, one row per
cap ID) go to data/readings.js; only rows with something written are kept.

--missing prints, as a JSON "values" body, the IDs that are in Cap listing
but not yet in Cap readings column A, in Cap listing order, ready to append
to the bottom of 'Cap readings'!A:A. It never changes Cap listing.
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
    bump("pop-a-cap.html", "messages")
    print(f"{len(msgs)} tag messages -> {out.relative_to(ROOT)}")


READING_COLS = ["Keyword", "Message", "Reversed message", "Answer", "Reversed answer",
                "Yes/No message", "Yes/No reversed message"]


def table(path, marker):
    """Header row (found by its MARKER cell) and data rows, blank leading columns dropped."""
    rows = load_values(path)
    header_idx = next(i for i, r in enumerate(rows) if any(c.strip() == marker for c in r))
    header = rows[header_idx]
    first = next(i for i, c in enumerate(header) if c.strip())
    header = [c.strip() for c in header[first:]]
    return header, [[c.strip() for c in r[first:]] for r in rows[header_idx + 1:]]


def build_readings(path):
    header, rows = table(path, "ID")
    missing = [c for c in ["ID", *READING_COLS] if c not in header]
    if missing:
        sys.exit(f"Cap readings: missing columns {missing}")
    idx = [header.index(c) for c in ["ID", *READING_COLS]]
    cell = lambda r, i: r[i] if i < len(r) else ""
    out_rows = []
    for r in rows:
        vals = [cell(r, i) for i in idx]
        if vals[0] and any(vals[1:]):
            out_rows.append(vals)
    out = ROOT / "data" / "readings.js"
    out.write_text(
        "// Lời đọc Tarot riêng cho từng nắp, đồng bộ từ tab \"Cap readings\" bằng scripts/build_data.py. Đừng sửa tay.\n"
        f"// Cập nhật: {time.strftime('%Y-%m-%d %H:%M UTC', time.gmtime())}\n"
        f"window.CAP_READINGS = {json.dumps({'header': ['ID', *READING_COLS], 'rows': out_rows}, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    bump("pop-a-cap.html", "readings")
    print(f"{len(out_rows)} cap readings -> {out.relative_to(ROOT)}")


def missing_ids(cap_path, readings_path):
    cap_header, caps = table(cap_path, "ID")
    have = {r[0] for r in table(readings_path, "ID")[1] if r}
    i = cap_header.index("ID")
    seen, todo = set(), []
    for r in caps:
        cid = r[i] if i < len(r) else ""
        if cid and cid not in have and cid not in seen:
            seen.add(cid)
            todo.append([cid])
    print(json.dumps({"values": todo}, ensure_ascii=False))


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
    bump("pop-a-cap.html", "snapshot")

    print(f"{len(caps)} caps, {len(codes)} country codes -> {out.relative_to(ROOT)}")


if __name__ == "__main__":
    args = sys.argv[1:]
    if len(args) == 2 and args[0] == "--messages":
        build_messages(args[1])
    elif len(args) == 2 and args[0] == "--readings":
        build_readings(args[1])
    elif len(args) == 3 and args[0] == "--missing":
        missing_ids(args[1], args[2])
    elif len(args) in (2, 3, 4) and not args[0].startswith("-"):
        main(args[0], args[1])
        if len(args) >= 3:
            build_messages(args[2])
        if len(args) == 4:
            build_readings(args[3])
    else:
        sys.exit(__doc__)
