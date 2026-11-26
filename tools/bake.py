import base64
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / "src" / "atlases"
out.mkdir(exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    page = browser.new_page()
    page.on("pageerror", lambda error: print(error))
    page.goto(os.getenv("GLYPH_BAKE_URL", "http://127.0.0.1:5177/tools/bake.html"))
    page.wait_for_function("Boolean(window.bakeAtlases)")
    for name, data_url in page.evaluate("window.bakeAtlases()"):
        data = base64.b64decode(data_url.split(",", 1)[1])
        if len(data) < 2000:
            raise ValueError(f"{name} atlas rendered empty")
        (out / f"{name}.png").write_bytes(data)
        print(f"{name}: {len(data):,} bytes")
    browser.close()
