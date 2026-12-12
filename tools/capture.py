#!/usr/bin/env python3
"""Capture the three Tideline screenshots from a real build, offline.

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
SHOTS = [("1-board.png", "board"), ("2-detail.png", "detail"), ("3-filtered.png", "filtered")]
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


def settle(page):
    page.wait_for_load_state("load")
    page.evaluate("document.fonts && document.fonts.ready ? document.fonts.ready.then(() => true) : true")
    page.wait_for_timeout(250)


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
        # Lending rows on the board: the snapshot's Lending protocols that are ranked.
        snap = json.loads(snapshot.read_text(encoding="utf-8"))
        board = json.loads((index.parent.parent / "board.json").read_text(encoding="utf-8"))
        lending = {p["slug"] for p in snap["protocols"] if p.get("category") == "Lending"}
        expected_lending = sum(1 for r in board["rows"] if r["slug"] in lending)
        if expected_lending == 0:
            sys.exit("capture: the board has no Lending rows; the filtered view cannot be captured")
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

                # 1. the default board
                page.goto(url)
                settle(page)
                # Expected counts come from the build itself and the snapshot, never hardcoded.
                # `board` was read once above, from the preview build.
                expected_rows = len(board["rows"])
                total = page.eval_on_selector_all("#body tr", "els => els.length")
                if total != expected_rows:
                    sys.exit(f"capture: the board shows {total} rows, board.json has {expected_rows}")
                page.screenshot(path=str(outdir / "1-board.png"))

                # 2. Axis: type in the search box, click the first row, verify the detail
                page.fill("#q", "Axis")
                page.wait_for_timeout(200)
                page.click("#body tr:first-child")
                page.wait_for_selector("#detail:not([hidden])", timeout=5000)
                detail = page.inner_text("#detail")
                for needle in ("30,011,568", "Solomon USDv"):
                    if needle not in detail:
                        sys.exit(f"capture: the detail view lacks {needle!r}")
                steps = page.eval_on_selector_all("#detail .steps > li", "els => els.length")
                if steps != 5:
                    sys.exit(f"capture: the plan shows {steps} steps, expected 5")
                page.screenshot(path=str(outdir / "2-detail.png"))

                # 3. Lending only, ordered by TVL descending, pointer off the UI
                page.goto(url)
                settle(page)
                page.select_option("#f-cat", "Lending")
                page.wait_for_timeout(200)
                count = page.eval_on_selector_all("#body tr", "els => els.length")
                if count != expected_lending:
                    sys.exit(f"capture: Lending shows {count} rows, the snapshot and board say {expected_lending}")
                page.click("[data-sort=tvl]")
                page.click("[data-sort=tvl]")
                page.wait_for_timeout(150)
                order = page.eval_on_selector_all("#body tr td:nth-child(4)", "els => els.map(e => e.textContent)")
                if page.get_attribute("th:nth-child(4)", "aria-sort") != "descending":
                    sys.exit("capture: the TVL sort did not read as descending")
                page.mouse.move(1420, 930)
                page.wait_for_timeout(150)
                page.screenshot(path=str(outdir / "3-filtered.png"))
                print("capture: lending rows in view order:", ", ".join(order[:4]), "...")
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
    print("capture: three screenshots written, the page reported no errors")
    return 0


if __name__ == "__main__":
    sys.exit(main())