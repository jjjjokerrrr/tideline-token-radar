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
VIEW = (1440, 960)
NO_OVERFLOW = 'document.documentElement.scrollWidth <= innerWidth + 1'
def no_overflow(page):
    """The page must not scroll sideways at 1440."""
    if not page.evaluate(NO_OVERFLOW):
        sys.exit("capture: the page overflows horizontally")
MAX_BYTES = 512 * 1024
NAMES = ["1-board.png", "2-detail.png", "3-filtered.png", "4-audit.png"]
MAX_BYTES = 512 * 1024

def main():
    ap = argparse.ArgumentParser(description="Capture the four Tideline screenshots from a real offline build.")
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
        data_js = (index.parent.parent / "data.js").read_text(encoding="utf-8")
        payload = data_js[data_js.index("window.TIDELINE = ") + len("window.TIDELINE = "):].strip()
        page_data = json.loads(payload[:-1] if payload.endswith(";") else payload)
        rows = page_data.get("rows") or []
        summary = page_data.get("summary") or {}
        total = len(rows)
        if total != summary.get("candidates"):
            sys.exit(f"capture: data.js carries {total} rows, summary says {summary.get('candidates')}")
        onre = next((r for r in rows if r["slug"] == "onre"), None)
        if onre is None:
            sys.exit("capture: data.js has no onre row")
        onre_value = f"${onre['implied_value_usd']:,}"
        rwa = [r for r in rows if (r.get("category") or "") == "RWA"]
        url = index.as_uri()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=find_browser(), headless=True,
                args=["--disable-background-networking", "--no-first-run", "--disable-sync"])
            try:
                ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 960}, device_scale_factor=1)
                page = ctx.new_page()
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
                page.on("request", lambda r: None if r.url.startswith("file:") else errors.append("offline: " + r.url))
                # 1. the default board: checks pass, OnRe is selected, nine rows fit, the chart is drawn
                page.goto(url)
                settle(page)
                if page.query_selector("#checks.bad"):
                    sys.exit("capture: #checks fails: " + page.inner_text("#checks")[:160])
                if "OK" not in page.inner_text("#checks"):
                    sys.exit("capture: #checks does not show OK")
                rows_seen = page.query_selector_all("#body tr")
                if len(rows_seen) != total:
                    sys.exit("capture: the board shows " + str(len(rows_seen)) + " rows, data.js has " + str(total))
                page.click('#body tr[data-slug="onre"]')
                settle(page)
                if not page.query_selector('#body tr.sel[data-slug="onre"]'):
                    sys.exit("capture: onre is not the selected row")
                visible = page.evaluate(
                    "() => [...document.querySelectorAll('#body tr')].filter((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length")
                if visible < 9:
                    sys.exit("capture: only " + str(visible) + " board rows are on screen, expected 9")
                if not page.query_selector("#side svg circle[data-point]"):
                    sys.exit("capture: the side chart drew no points")
                no_overflow(page)
                page.screenshot(path=str(outdir / "1-board.png"))
                # 2. OnRe: open the row, then check the formula, a named comparable and the seven steps
                page.click('#body tr[data-slug="onre"] [data-open]')
                page.wait_for_selector("#other .vsteps li", timeout=8000)
                settle(page)
                detail = page.inner_text("#other")
                if onre_value not in detail:
                    sys.exit("capture: the detail lacks the onre value " + onre_value)
                for needle in ("What sets the value", "Paper trial", "Seven-step research plan"):
                    if needle not in detail:
                        sys.exit("capture: the detail lacks " + needle)
                if not page.query_selector("#other .vform"):
                    sys.exit("capture: the detail shows no formula line")
                steps = page.query_selector_all("#other .vsteps li")
                if len(steps) != 7:
                    sys.exit("capture: the plan shows " + str(len(steps)) + " steps, expected 7")
                for el in steps:
                    box = el.bounding_box()
                    if box is None or box["y"] < 0 or box["y"] + box["height"] > VIEW[1]:
                        sys.exit("capture: a plan step is outside the first screen")
                no_overflow(page)
                page.screenshot(path=str(outdir / "2-detail.png"))
                # 3. the board again, RWA only at a 5% pool, OnRe still selected
                page.goto(url)
                settle(page)
                page.select_option("#cat", "RWA")
                page.focus("#pool")
                page.keyboard.press("Home")
                for _ in range(50):
                    page.keyboard.press("ArrowRight")
                settle(page)
                if page.input_value("#pool") != "5":
                    sys.exit("capture: the pool slider reads " + page.input_value("#pool") + ", expected 5")
                settle(page)
                shown = page.query_selector_all("#body tr")
                if len(shown) != len(rwa):
                    sys.exit("capture: RWA shows " + str(len(shown)) + " rows, expected " + str(len(rwa)))
                if "7 cover costs" not in page.inner_text("#stats"):
                    sys.exit("capture: the stats line does not show seven covered rows: " + page.inner_text("#stats"))
                page.click('#body tr[data-slug="onre"]')
                settle(page)
                head_text = page.inner_text("#head")
                if "Net" not in head_text or "Covers" not in head_text:
                    sys.exit("capture: the filtered table has no Net and Covers columns")
                no_overflow(page)
                page.screenshot(path=str(outdir / "3-filtered.png"))
                # 4. the model page with its first prediction fold open
                page.click(".nav [data-page=model]")
                page.wait_for_selector("#other .vcard table", timeout=8000)
                if "Where the value comes from" not in page.inner_text("#other"):
                    sys.exit("capture: the model page did not render")
                folds = page.query_selector_all("#other details")
                if len(folds) < 2:
                    sys.exit("capture: the model page shows " + str(len(folds)) + " folds")
                folds[0].query_selector("summary").click()
                settle(page)
                counts = page.evaluate(
                    "() => [...document.querySelectorAll('#other details')].map((d) => d.querySelectorAll('tbody tr').length)")
                if len(counts) < 2 or counts[0] == 0 or counts[1] == 0:
                    sys.exit("capture: the prediction folds are empty: " + str(counts))
                no_overflow(page)
                page.screenshot(path=str(outdir / "4-audit.png"))
                print("capture: rows", total, "| RWA", len(rwa), "| folds", counts)
            finally:
                browser.close()
    if errors:
        sys.exit("capture: the page reported errors: " + " | ".join(errors[:5]))
    for name in NAMES:
        pth = outdir / name
        size = pth.stat().st_size
        if size >= MAX_BYTES:
            sys.exit("capture: " + name + " is " + str(size) + " bytes, over " + str(MAX_BYTES))
        print("capture: " + name + " written to " + str(outdir) + " (" + str(size) + " bytes)")
    print("capture: four screenshots written, the page reported no errors")
    return 0
if __name__ == "__main__":
    sys.exit(main())
