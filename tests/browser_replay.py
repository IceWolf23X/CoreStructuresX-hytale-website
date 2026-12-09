"""Optional local smoke test. Run directly with Python Playwright and Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from shutil import which
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class StaticSite(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


def exercise(browser, url, steps, width):
    page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url + "#replay")
    panel = page.locator("[data-csx-replay]")
    slider = panel.get_by_role("slider")
    jump = panel.locator(".replay-junction")
    expect(slider).to_be_visible(timeout=10_000)
    expect(slider).to_have_value("1")
    expect(panel.locator(".replay-name")).to_have_text("Ingresso a croce")
    expect(panel.locator("[data-field=open]")).to_have_text("4")
    expect(panel.locator("[data-field=route]")).to_have_text("Origine comune")
    for direction in ("nord", "est", "sud", "ovest"):
        expect(panel.locator(".replay-doors")).to_contain_text(direction)
    start = panel.locator(".replay-start")
    start.click()
    built_arms = [s for s in steps if s["parent"] == 0]
    assert len(built_arms) == 4 and all(s["children"] and not s["closing"] for s in built_arms)
    expect(slider).to_have_value(str(built_arms[-1]["index"] + 1))
    expect(start).to_have_text("Ingresso a croce")
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    snapshot = panel.locator("canvas").evaluate("c => c.toDataURL()")
    zoom = panel.get_by_role("button", name="Zoom sulla posa")
    zoom.click()
    expect(zoom).to_have_attribute("aria-pressed", "true")
    assert snapshot != panel.locator("canvas").evaluate("c => c.toDataURL()")
    zoom.click()
    assert snapshot == panel.locator("canvas").evaluate("c => c.toDataURL()")
    plan = panel.get_by_role("button", name="Pianta XZ")
    plan.click()
    expect(plan).to_have_attribute("aria-pressed", "true")
    assert snapshot != panel.locator("canvas").evaluate("c => c.toDataURL()")

    slider.press("End")
    expect(panel.locator("[data-field=phase]")).to_have_text("Chiusura")
    expect(panel.locator("[data-field=open]")).to_have_text("0")
    expect(panel.get_by_role("button", name="Modulo successivo")).to_be_disabled()
    jump.click()
    expect(panel.locator("[data-field=route]")).to_have_text("Laterale")
    step = steps[int(slider.input_value()) - 1]
    assert len(step["children"]) == 3
    expect(panel.locator("[role=status]")).to_contain_text("Uscite verso")
    spine = panel.locator(".replay-spine")
    spine.click()
    expect(panel.locator("[data-field=route]")).to_have_text("Principale")
    current = steps[int(slider.input_value()) - 1]
    parent = steps[current["parent"]]
    assert parent["children"][0]["id"] == current["consumed"]
    heading = parent["children"][0]["facing"]
    continuation = current["children"][0]
    assert continuation["facing"] == heading
    labels = {"WEST": "ovest", "NORTH": "nord", "SOUTH": "sud"}
    expect(spine).to_have_text(f"Dorsale verso {labels[heading]}")
    assert any(step["consumed"] == continuation["id"] and not step["closing"] for step in steps)
    start.click()
    expect(panel.locator("[data-field=open]")).to_have_text("4")
    slider.press("End")
    slider.press("Home")
    expect(panel.locator("[data-field=phase]")).to_have_text("Avvio")
    expect(panel.get_by_role("button", name="Modulo precedente")).to_be_disabled()
    slider.press("ArrowRight")
    expect(slider).to_have_value("2")
    panel.get_by_role("button", name="Riproduci replay").click()
    expect(slider).not_to_have_value("2", timeout=3500)
    panel.get_by_role("button", name="Pausa replay").click()
    expect(panel.get_by_role("button", name="Riproduci replay")).to_be_visible()
    assert not errors, errors
    page.close()


def main():
    steps = json.loads((ROOT / "assets/labyrinth-replay.json").read_text())["steps"]
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(StaticSite, directory=str(ROOT)))
    with server, sync_playwright() as playwright:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            url = f"http://127.0.0.1:{server.server_port}/index.html"
            browser = playwright.chromium.launch(executable_path=which("chromium"))
            for width in (320, 768, 1440):
                exercise(browser, url, steps, width)
                print(f"{width}px: controlli, incroci e pianta verificati")
            page = browser.new_page(java_script_enabled=False)
            page.goto(url)
            poster = page.get_by_role("link", name="Apri la pianta completa")
            expect(poster).to_be_visible()
            expect(page.locator(".replay-player")).to_be_hidden()
            poster.click()
            assert page.url.endswith("/assets/labyrinth-seed61.svg")
            print("Pianta consultabile senza JavaScript")
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
