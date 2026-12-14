"""Optional synthetic integration smoke; npm run export:web first, set CHROMIUM_BINARY."""
import os, re, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parent.parent
with subprocess.Popen(["node", "tests/branded-food-browser-server.cjs"], cwd=root, stdout=subprocess.PIPE,
                      text=True) as fixture:
    try:
        base = fixture.stdout.readline().strip()
        assert re.fullmatch(r"http://127\.0\.0\.1:[1-9]\d*", base), base
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ["CHROMIUM_BINARY"], headless=True,
                                         args=["--no-sandbox", "--disable-dev-shm-usage"])
            ctx = browser.new_context(viewport={"width":360,"height":820}, has_touch=True, locale="en-US", timezone_id="America/Chicago")
            external = []
            ctx.route("**/*", lambda route: route.continue_() if route.request.url.startswith(base + "/")
                      else (external.append(route.request.url), route.abort())[-1])
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda err: errors.append(str(err)))
            def b(name): return page.get_by_role("button", name=name, exact=True)
            def text(value): return page.get_by_text(value, exact=True)
            def search(value):
                page.get_by_role("textbox",name="Packaged food or brand").fill(value)
                b("Search USDA labels").click()
            page.goto(base + "/food-log?entry=food")
            expect(page.get_by_role("heading",name="Diary",exact=True)).to_be_visible()
            b("Previous day").click()
            date_before = page.get_by_text(re.compile(r"^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Za-z]+ \d+, \d{4}$")).first.inner_text()
            b("Find packaged food").click()
            search("Fixture Oat Squares")
            page.get_by_role("button",name=re.compile("Synthetic No Label Co")).click()
            expect(page.get_by_text(re.compile("missing a current usable serving"))).to_be_visible()
            expect(b("Use label amounts in diary form")).to_have_count(0)
            page.get_by_role("button",name=re.compile("Synthetic Label Co")).click()
            expect(text("One labeled serving: 30 g. Enter how many of these servings you ate.")).to_be_visible()
            page.get_by_role("textbox",name="Label servings eaten").fill("1.5")
            expect(text("180 kcal · 6.3 g protein · 29.25 g carbohydrates · 0 g fat for this portion")).to_be_visible()
            b("Use label amounts in diary form").click()
            expect(page.get_by_role("textbox",name="Food name")).to_have_value("Synthetic Label Co · Fixture Oat Squares")
            expect(page.get_by_role("textbox",name="Calories (kcal)",exact=True)).to_have_value("180")
            expect(page.get_by_role("heading",name="Foods logged for this date")).to_have_count(0)
            expect(text(date_before)).to_be_visible()
            b("Save food entry").click()
            expect(page.get_by_role("heading",name="Foods logged for this date")).to_be_visible()
            expect(text("180 kcal · 6.3 g protein · 29.25 g carbohydrates · 0 g fat")).to_be_visible()
            b("Today").click()
            expect(page.get_by_role("heading",name="Foods logged for this date")).to_have_count(0)
            b("Log a food").click()
            page.get_by_role("textbox",name="Food name").fill("Manual fallback test")
            b("Find packaged food").click()
            search("No results fixture")
            expect(page.get_by_text(re.compile("No matching packaged foods"))).to_be_visible()
            search("Disabled fixture")
            expect(page.get_by_text(re.compile("Packaged-food lookup is unavailable"))).to_be_visible()
            expect(page.get_by_role("textbox",name="Food name")).to_have_value("Manual fallback test")
            expect(page.get_by_role("textbox",name="Calories (kcal)",exact=True)).to_have_value("")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            assert not external, external
            assert not errors, errors
            ctx.close()
            browser.close()
            print("PASS browser: dated log, brand and label match, incomplete fallback, 1.5 servings, explicit Save, date isolation, no-result and disabled fallbacks, no remote requests or script errors.")
    finally:
        fixture.terminate()
        fixture.wait(timeout=10)
