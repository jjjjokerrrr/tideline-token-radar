#!/usr/bin/env python3
"""Capture the four Tideline screenshots from a real build, offline.

    python tools/capture.py --input <snapshot.json> [--out screenshots]

The script runs the project's own main.ts in --preview mode into a temporary
directory inside the repository, opens the generated dashboard/index.html with
a local headless Chromium over file://, and takes plain viewport screenshots.
It never edits the page, the data or the pixels: what is captured is what a
browser renders. Only the temporary directory this run created is removed.

Requirements: Python Playwright (with sync_playwright) and a local Chromium or
Edge. Nothing is installed or downloaded here.
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
SHOTS = [("1-board.png", "board"), ("2-detail.png", "detail"), ("3-filtered.png", "filtered"), ("4-audit.png", "model")]
MAX_BYTES = 512 * 1024


def find_browser():
    """A local Chromium, else a local Edge. No download, no recorded path."""
    home = Path.home()
    for p in sorted((home / "AppData" / "Local" / "ms-playwright").glob("chromium-*/chrome-win64/chrome.exe")):
        if p.exists():
            return str(p)
    for p in (Path(r"C:/Program Files/Microsoft/Edge/Application/msedge.exe"),
              Path(r"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe")):
        if p.exists():
            return str(p)
    sys.exit("capture: no local Chromium or Edge found; nothing was installed")


def build(snapshot: Path, workdir: Path) -> Path:
    """Run main.ts --preview into workdir; it returns index.html's directory."""
    out = workdir / "build"
    cmd = ["node", str(PROJECT / "main.ts"), "--input", str(snapshot.resolve()), "--output", str(out), "--preview"]
    res = subprocess.run(cmd, cwd=str(PROJECT), capture_output=True, text=True)
    if res.returncode != 0:
        sys.exit("capture: main.ts failed\n" + (res.stderr or res.stdout))
    index = out / "dashboard" / "index.html"
    if not index.is_file():
        sys.exit("capture: the build wrote no dashboard/index.html")
    print(res.stdout.strip())
    return index


VIEW = (1440, 960)

FULLY_ON_SCREEN = '''([el, [w, h]]) => {
  const b = el.getBoundingClientRect();
  return b.width > 0 && b.height > 0 && b.left >= 0 && b.top >= 0 && b.right <= w && b.bottom <= h;
}'''

def on_screen(page, selector: str) -> bool:
    """True when every match sits fully inside the viewport and has a real box."""
    handles = page.query_selector_all(selector)
    if not handles:
        return False
    return all(page.evaluate(FULLY_ON_SCREEN, [h, list(VIEW)]) for h in handles)

def settle(page):
    page.wait_for_load_state("load")
    page.evaluate("document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true")
    page.wait_for_timeout(250)
    page.mouse.move(1438, 900)
    page.evaluate("window.scrollTo(0, 0)")


def main():
    ap = argparse.ArgumentParser(description="Capture Tideline screenshots from a real offline build.")
    ap.add_argument("--input", required=True, help="snapshot.json path")
    ap.add_argument("--out", default=str(PROJECT / "screenshots"), help="output directory")
    args = ap.parse_args()

    snapshot = Path(args.input)
    if not snapshot.is_file():
        sys.exit(f"capture: no snapshot at {snapshot}")
    outdir = Path(args.out)
    outdir.mkdir(parents=True, exist_ok=True)

    from playwright.sync_api import sync_playwright

    errors = []
    with tempfile.TemporaryDirectory(dir=str(PROJECT), prefix="_capture_") as tmp:
        index = build(snapshot, Path(tmp))
        snap = json.loads(snapshot.read_text(encoding="utf-8"))
        board = json.loads((index.parent.parent / "board.json").read_text(encoding="utf-8"))
        basis = {p["slug"] for p in snap["protocols"] if p.get("category") == "Basis Trading"}
        expected_basis = sum(1 for r in board["rows"] if r["slug"] in basis)
        if expected_basis == 0:
            sys.exit("capture: the board has no Basis Trading rows; the filtered view cannot be captured")
        # The values the page must show come from the generated board, not from
        # literals: the Axis row and its rank, and the filtered group median under
        # the same rule the page uses (sort, then (a+b+1)//2 for an even count).
        axis = next((r for r in board["rows"] if r["slug"] == "axis"), None)
        if axis is None:
            sys.exit("capture: board.json has no axis row; the detail view cannot be captured")
        axis_value = f"${axis['implied_value_usd']:,}"
        axis_rank = f"#{axis['rank']}"
        basis_values = sorted(r["implied_value_usd"] for r in board["rows"] if r["slug"] in basis)
        n = len(basis_values)
        basis_median = basis_values[(n - 1) // 2] if n % 2 else (basis_values[n // 2 - 1] + basis_values[n // 2] + 1) // 2
        basis_median_text = f"${basis_median:,}"
        # board.json carries only slug, name, rank, implied_value_usd and farm_steps.
        # The paper budget lives in data.js, so read the generated page data as text
        # (window.TIDELINE = {...};) and parse the JSON after that prefix. No eval.
        data_js = (index.parent.parent / "data.js").read_text(encoding="utf-8")
        marker = "window.TIDELINE = "
        start = data_js.index(marker) + len(marker)
        payload = data_js[start:].strip()
        if payload.endswith(";"):
            payload = payload[:-1]
        page_data = json.loads(payload)
        axis_full = next((r for r in page_data["rows"] if r["slug"] == "axis"), None)
        if axis_full is None:
            sys.exit("capture: data.js has no axis row; the detail view cannot be captured")
        budget = round(float(axis_full["scenario"]["break_even_usd"]), 2)
        budget_text = f"${budget:,.2f}"
        url = index.as_uri()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=find_browser(), headless=True,
                args=["--disable-background-networking", "--no-first-run", "--disable-sync"])
            try:
                ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 960}, device_scale_factor=1)
                page = ctx.new_page()
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("request", lambda r: None if r.url.startswith("file:") else errors.append("offline: " + r.url))
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

                # 1. the default board from the top: its checks pass, ten columns, ten rows on screen
                page.goto(url)
                settle(page)
                page.evaluate("window.scrollTo(0, 0)")
                verify = page.inner_text("#verify")
                if "bad" in (page.get_attribute("#verify", "class") or "") or "Checks failed" in verify:
                    sys.exit(f"capture: the page reports failed checks: {verify!r}")
                cols = page.eval_on_selector_all("#head th", "els => els.length")
                expected_rows = len(board["rows"])
                total = page.eval_on_selector_all("#body tr", "els => els.length")
                if total != expected_rows:
                    sys.exit(f"capture: the board shows {total} rows, board.json has {expected_rows}")
                if cols != 10:
                    sys.exit(f"capture: the board shows {cols} columns, expected 10")
                visible = page.eval_on_selector_all(
                    "#body tr",
                    "els => els.filter(e => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length")
                if visible < 10:
                    sys.exit(f"capture: only {visible} board rows are on the first screen, expected 10 or more")
                points = page.eval_on_selector_all("#panel svg [data-point]", "els => els.length")
                if points < 5:
                    sys.exit(f"capture: the chart shows {points} points, expected a populated scatter")
                page.screenshot(path=str(outdir / "1-board.png"))

                # 2. Axis: search, open the first row, check the detail figures and seven steps
                page.fill("#q", "Axis")
                page.wait_for_timeout(200)
                page.click("#body tr:first-child")
                page.wait_for_selector("#row:not([hidden])", timeout=5000)
                settle(page)
                detail = page.inner_text("#row")
                for needle in (axis_value, axis_rank, "ZEROBASE"):
                    if needle not in detail:
                        sys.exit(f"capture: the detail view lacks {needle!r} (Axis {axis_value}, rank {axis_rank})")
                w_val = page.inner_text("#w-val").strip()
                w_rank = page.inner_text("#w-rank").strip()
                if w_rank != f"{axis_rank}/{total}":
                    sys.exit(f"capture: rank field reads {w_rank!r}, expected {axis_rank}/{total}")
                if w_val != axis_value:
                    sys.exit(f"capture: sandbox shows {w_val!r}, board says {axis_value}")
                for sel in ("#b-be", "#w-val", "#b-need"):
                    if not on_screen(page, sel):
                        sys.exit(f"capture: {sel} is not fully on the first screen of the detail")
                b_be = page.inner_text("#b-be").strip()
                if b_be != budget_text:
                    sys.exit(f"capture: budget shows {b_be!r}, data.js says {budget_text}")
                steps = page.eval_on_selector_all("#row .steps > li", "els => els.filter(e => e.offsetHeight > 0).length")
                if steps != 7:
                    sys.exit(f"capture: the plan shows {steps} steps, expected 7")
                if not on_screen(page, "#row .steps > li"):
                    sys.exit("capture: a plan step is not fully on the first screen of the detail")
                page.screenshot(path=str(outdir / "2-detail.png"))

                # 3. Basis Trading only: its rows, the pool card and its buttons on screen
                page.goto(url)
                settle(page)
                page.select_option("#f-cat", "Basis Trading")
                page.wait_for_timeout(300)
                page.evaluate("window.scrollTo(0, 0)")
                count = page.eval_on_selector_all("#body tr", "els => els.length")
                if count != expected_basis:
                    sys.exit(f"capture: Basis Trading shows {count} rows, the board says {expected_basis}")
                if page.get_attribute("#fbar", "hidden") is not None:
                    sys.exit("capture: the filter bar is hidden while a filter is active")
                bar = page.inner_text("#fbar")
                if basis_median_text not in bar:
                    sys.exit(f"capture: the filter bar lacks the median {basis_median_text}: {bar!r}")
                for sel in ("#pool", "#pool-out"):
                    if not on_screen(page, sel):
                        sys.exit(f"capture: {sel} is not fully on screen under the table")
                buttons = page.eval_on_selector_all(
                    "#pool-out [data-open]",
                    "els => els.filter(e => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length")
                if buttons < expected_basis:
                    sys.exit(f"capture: {buttons} pool buttons are on screen, expected {expected_basis}")
                if not page.inner_text("#pool-n").strip():
                    sys.exit("capture: the pool card shows no cover-cost count")
                page.mouse.move(1438, 900)
                page.wait_for_timeout(150)
                page.screenshot(path=str(outdir / "3-filtered.png"))
                print("capture: basis trading rows:", count, "| filter bar:", bar.replace(chr(10), " ")[:120])
                # 4. Model tests: the comparison table, then the opened Newer blocks fold
                page.click(".tabs [data-view=model]")
                page.wait_for_selector("#model table", timeout=5000)
                models = page.eval_on_selector_all("#model .card table tbody tr", "els => els.length")
                if models != 5:
                    sys.exit(f"capture: the comparison table shows {models} model rows, expected exactly 5")
                folds = page.query_selector_all("#model details")
                if len(folds) < 2:
                    sys.exit(f"capture: the model page shows {len(folds)} folds, expected at least 2")
                folds[1].query_selector("summary").click()
                page.wait_for_timeout(200)
                settle(page)
                counts = page.eval_on_selector_all("#model details tbody", "els => els.map(d => d.rows.length)")
                if len(counts) < 2 or counts[0] != 90 or counts[1] != 34:
                    sys.exit(f"capture: the folds hold {counts}, expected 90 and 34 rows")
                text = page.inner_text("#model")
                for bad_word in ("NaN", "undefined"):
                    if bad_word in text:
                        sys.exit(f"capture: the model page shows {bad_word!r}")
                page.mouse.move(1438, 900)
                page.wait_for_timeout(150)
                page.screenshot(path=str(outdir / "4-audit.png"))
                print("capture: model rows:", models, "| fold rows:", counts)
            finally:
                browser.close()

    if errors:
        sys.exit("capture: the page reported errors: " + " | ".join(errors[:5]))
    for name, _ in SHOTS:
        p = outdir / name
        size = p.stat().st_size
        if size >= MAX_BYTES:
            sys.exit(f"capture: {name} is {size} bytes, over the {MAX_BYTES} cap")
        print(f"capture: {p.name} written to {outdir} ({size} bytes)")
    print("capture: four screenshots written, the page reported no errors")
    return 0


if __name__ == "__main__":
    sys.exit(main())
