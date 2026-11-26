import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base = os.getenv("GLYPH_TEST_URL", "http://127.0.0.1:5177/")
screenshots = os.getenv("GLYPH_SCREENSHOTS")
animations = [
    "Scanline Forge", "Glyph Fracture", "Spiral Vortex", "Code Rain", "Shock Rings",
    "Orbital Weave", "Photon Trace", "Gravity Fold", "Chromatic Echo", "Nebula Assembly",
]

with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    context = browser.new_context(**playwright.devices["iPhone 14"])
    page = context.new_page()
    page.set_viewport_size({"width": 402, "height": 874})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(base, wait_until="networkidle")
    expect(page.get_by_role("heading", name="Choose your ANSI motion.")).to_be_visible()
    expect(page.locator("#deck-options button")).to_have_count(10)
    expect(page.get_by_role("button", name="Scanline Forge", exact=True)).to_have_attribute("aria-pressed", "true")

    expect(page.locator("canvas")).to_be_visible()
    page.wait_for_function("!document.querySelector('#time-label').textContent.startsWith('00:00')")
    page.get_by_role("button", name="Pause", exact=True).click()
    at_pause = page.locator("#time-label").text_content()
    page.wait_for_timeout(1100)
    expect(page.locator("#time-label")).to_have_text(at_pause)
    snapshots = set()
    for name in animations:
        page.get_by_role("button", name=name, exact=True).click()
        expect(page.get_by_role("link", name="Play " + name)).to_be_visible()
        snapshots.add(page.locator(".phone canvas").screenshot(animations="disabled"))
    assert len(snapshots) == len(animations), "Distinct motion options must render distinct frames"
    page.get_by_role("button", name="Reduce motion").click()
    expect(page.get_by_role("button", name="Reduce motion")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Replay", exact=True).click()
    expect(page.locator("#time-label")).to_have_text("00:00 / 00:12")
    expect(page.get_by_role("button", name="Pause", exact=True)).to_be_visible()

    page.get_by_role("button", name="Orbital Weave", exact=True).click()
    page.get_by_role("link", name="Play Orbital Weave").click()
    expect(page.get_by_role("combobox", name="ROUTE")).to_be_visible()
    expect(page.locator(".game-screen")).to_have_attribute("data-animation", "orbit")
    expect(page.locator("#route-picker option")).to_have_count(4)
    expect(page.get_by_role("button", name="Reduce motion")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Reduce motion").click()
    page.get_by_role("button", name="Sound on").click()
    expect(page.get_by_role("button", name="Sound off")).to_have_attribute("aria-pressed", "true")
    page.get_by_role("button", name="Launch").click()
    expect(page.locator(".game-screen")).to_have_attribute("data-status", "flying")
    expect(page.locator(".hud-score b")).not_to_have_text("000000", timeout=6500)
    expect(page.locator(".route-time")).to_have_text("00:57", timeout=7000)

    canvas = page.locator("canvas").bounding_box()
    start = {"x": canvas["x"] + canvas["width"] * .49, "y": canvas["y"] + canvas["height"] * .89, "id": 1}
    moved = {**start, "x": start["x"] - 95}
    client = context.new_cdp_session(page)
    client.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [start]})
    client.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [moved]})
    page.wait_for_timeout(400)

    if screenshots:
        folder = Path(screenshots)
        folder.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(folder / "game-mobile.png"))
    client.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.get_by_role("button", name="Pause game").click()
    expect(page.get_by_role("heading", name="Paused")).to_be_visible()
    paused_time = page.locator(".route-time").text_content()
    page.wait_for_timeout(1100)
    expect(page.locator(".route-time")).to_have_text(paused_time)
    page.get_by_role("button", name="Resume flight").click()
    expect(page.locator(".game-screen")).to_have_attribute("data-status", "flying")

    page.get_by_role("button", name="Pause game").click()
    page.get_by_role("link", name="Animations").click()
    expect(page.get_by_role("heading", name="Choose your ANSI motion.")).to_be_visible()
    page.set_viewport_size({"width": 375, "height": 667})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Narrow viewport overflows"
    assert not errors, errors
    browser.close()
    print("Gallery selection, playback, touch steering input, pause/resume and phone layout passed.")
