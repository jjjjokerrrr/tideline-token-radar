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

VIEW = (1440, 1092)

def settle(page):
    """Fonts and layout are done, the pointer is away and the page sits at the top."""
    page.wait_for_load_state("load")
    page.evaluate("document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true")
    page.mouse.move(0, 0)
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(220)

MAX_BYTES = 512 * 1024

NAMES = ["1-board.png", "2-detail.png", "3-filtered.png", "4-audit.png"]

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
        watchlist = page_data.get("snapshot", {}).get("watchlist") or []
        training = page_data.get("refit", {}).get("training_rows")
        flagged = sum(1 for r in rows if (r.get("scenario") or {}).get("guard"))
        url = index.as_uri()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                executable_path=find_browser(), headless=True,
                args=["--disable-background-networking", "--no-first-run", "--disable-sync", "--disable-gpu", "--disable-lcd-text", "--disable-partial-raster", "--run-all-compositor-stages-before-draw", "--force-color-profile=srgb"])
            try:
                ctx = browser.new_context(offline=True, viewport={"width": 1440, "height": 1092}, device_scale_factor=1)
                page = ctx.new_page()
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
                page.on("request", lambda r: None if r.url.startswith("file:") else errors.append("offline: " + r.url))
                # 1. the default board: one legend row and the whole side panel
                page.set_viewport_size({"width": 1440, "height": 1092})
                page.goto(url)
                settle(page)
                if page.query_selector("#checks.bad") or "OK" not in page.inner_text("#checks"):
                    sys.exit("capture: #checks fails: " + page.inner_text("#checks")[:160])
                if len(page.query_selector_all("#body tr")) != total:
                    sys.exit("capture: the board shows " + str(len(page.query_selector_all("#body tr"))) + " rows of " + str(total))
                if len(page.query_selector_all("#drop option")) != training:
                    sys.exit("capture: the peer menu lists " + str(len(page.query_selector_all("#drop option"))) + " of " + str(training) + " training rows")
                if page.inner_text("#b-watch") != f"{len(watchlist)}/{len(watchlist)}":
                    sys.exit("capture: the watchlist reads " + page.inner_text("#b-watch"))
                if str(flagged) not in page.inner_text("#holds"):
                    sys.exit("capture: #holds does not report " + str(flagged) + " identity checks")
                if len(page.query_selector_all(".rail .proof tr")) != 5:
                    sys.exit("capture: the proof table has " + str(len(page.query_selector_all(".rail .proof tr"))) + " rows")
                if len(page.query_selector_all("#side .stress tr")) != 5:
                    sys.exit("capture: the stress table has " + str(len(page.query_selector_all("#side .stress tr"))) + " rows")
                if not page.query_selector("#body tr.sel"):
                    sys.exit("capture: no row is selected on the default board")
                if page.evaluate("() => document.querySelector('.tablecol').scrollWidth > document.querySelector('.tablecol').clientWidth + 1"):
                    sys.exit("capture: the board table is wider than its column")
                side = page.inner_text("#side")
                for needle in ("Thin support", "7-step plan", "Drop reservoir-protocol", "Reverse chains"):
                    if needle not in side:
                        sys.exit("capture: the side column lacks " + needle)
                movers = page.inner_text("#movers")
                for needle in ("In", "Out"):
                    if needle not in movers:
                        sys.exit("capture: the movers lack an " + needle + " label")
                cta = page.query_selector("#side .cta").bounding_box()
                if cta is None or cta["y"] < 0 or cta["y"] + cta["height"] > 1092:
                    sys.exit("capture: the plan button sits outside the first screen")
                rows_in_view = page.evaluate(
                    "() => [...document.querySelectorAll('#body tr')].filter((e) => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length")
                if rows_in_view < 10:
                    sys.exit("capture: only " + str(rows_in_view) + " board rows are fully on screen")
                page.screenshot(path=str(outdir / "1-board.png"))
                # 2. OnRe: the estimate, the named peer, the trial and all seven steps
                page.set_viewport_size({"width": 1440, "height": 1140})
                page.click('#body [data-open="onre"]')
                page.wait_for_selector("#other .vsteps li", timeout=8000)
                settle(page)
                detail = page.inner_text("#other")
                for needle in (onre_value, "From TVL to cap", "Huma", "Farm economics", "7-step farm plan", "Redemption minimum", "Drop one", "Reverse chains", "Break-even pool", "Even a 10% pool falls short."):
                    if needle not in detail:
                        sys.exit("capture: the detail lacks " + needle)
                steps = page.query_selector_all("#other .vsteps li")
                if len(steps) != 7:
                    sys.exit("capture: the plan shows " + str(len(steps)) + " steps, expected 7")
                boxes = [el.bounding_box() for el in steps] + [page.query_selector("#other .vbtn").bounding_box()]
                for box in boxes:
                    if box is None or box["y"] < 0 or box["y"] + box["height"] > 1140:
                        sys.exit("capture: a plan step or the buttons sit outside the screen")
                clipped = page.evaluate("() => [...document.querySelectorAll('#other .vsteps summary')].filter((e) => e.scrollWidth > e.clientWidth + 1).length")
                if clipped:
                    sys.exit("capture: " + str(clipped) + " plan rows overflow their column")
                past = page.evaluate("() => [...document.querySelectorAll('#other .vsteps li')].filter((li) => [...li.querySelectorAll('.when')].some((w) => w.getBoundingClientRect().right > li.getBoundingClientRect().right + 1)).length")
                if past:
                    sys.exit("capture: " + str(past) + " plan rows push their time past the row")
                page.screenshot(path=str(outdir / "2-detail.png"))
                # 3. RWA at a 5% pool, switched to the paper view
                page.set_viewport_size({"width": 1440, "height": 1092})
                page.goto(url)
                settle(page)
                page.select_option("#cat", "RWA")
                page.focus("#pool")
                page.keyboard.press("Home")
                for _ in range(50):
                    page.keyboard.press("ArrowRight")
                page.click("#mode")
                settle(page)
                if page.input_value("#pool") != "5":
                    sys.exit("capture: the pool slider reads " + page.input_value("#pool"))
                if len(page.query_selector_all("#body tr")) != len(rwa):
                    sys.exit("capture: RWA shows " + str(len(page.query_selector_all("#body tr"))) + " rows of " + str(len(rwa)))
                if page.evaluate("() => document.querySelector('.tablecol').scrollWidth > document.querySelector('.tablecol').clientWidth + 1"):
                    sys.exit("capture: the board table is wider than its column")
                stats = page.locator("#stats b").all_text_contents()
                if stats[:4] != ["7", "3", "0", "1"]:
                    sys.exit("capture: the stats line reads " + str(stats))
                head = page.inner_text("#head")
                for needle in ("Half pool", "Low cap", "Net/h"):
                    if needle not in head:
                        sys.exit("capture: the paper table lacks " + needle)
                side = page.inner_text("#side")
                for needle in ("Lofty", "Vault Street", "-$57.63", "$170.89", "-$19.91"):
                    if needle not in side:
                        sys.exit("capture: the side column lacks " + needle)
                page.screenshot(path=str(outdir / "3-filtered.png"))
                # 4. the model lab, default group, without opening a fold
                page.set_viewport_size({"width": 1440, "height": 980})
                page.click(".nav [data-page=model]")
                page.wait_for_selector("#other .lab", timeout=8000)
                settle(page)
                lab = page.inner_text("#other")
                for needle in ("Held-out checks", "Sector out", "First chain out", "1,824"):
                    if needle not in lab:
                        sys.exit("capture: the model page lacks " + needle)
                if len(page.query_selector_all("#other [data-lab]")) != 4:
                    sys.exit("capture: the model page shows " + str(len(page.query_selector_all("#other [data-lab]"))) + " group buttons")
                tables = page.query_selector_all("#other .vcard table")
                rows_last = tables[-1].query_selector_all("tr") if tables else []
                if len(rows_last) - 1 != 90:
                    sys.exit("capture: the last table holds " + str(len(rows_last) - 1) + " data rows, expected 90")
                page.screenshot(path=str(outdir / "4-audit.png"))
                print("capture: rows", total, "| RWA", len(rwa), "| steps", len(steps))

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
