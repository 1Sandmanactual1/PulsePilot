
"""Phone QA for dated Diary portions and primary tabs. Run against a loopback-only web export."""
import datetime, json, os, sys, threading
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import expect, sync_playwright

# Reuse the established isolated HTTP and two fictional auth fixtures, not its older end-to-end assertions.
fixture = Path(__file__).with_name("nutrition-report-mobile.py").read_text()
exec(compile(fixture.split('srv=ThreadingHTTPServer',1)[0], "local-diary-fixture", "exec"))
class PortionFixture(Handler):
    def do_GET(self):
        route = self.path_only()
        if route == "/guest-today":
            self.path = "/guest-today.html"
        return super().do_GET()
srv=ThreadingHTTPServer(("127.0.0.1",19388),PortionFixture)
threading.Thread(target=srv.serve_forever,daemon=True).start()
old=(datetime.datetime.now(ZoneInfo("America/Chicago")).date()-datetime.timedelta(days=3)).isoformat()
food = "Fixture Foods · Synthetic Yogurt"
guest_key = "pulsepilot.guest-food-diary.v1"
ak = "pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
bk = "pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
seed = {
    guest_key: {"entries":[{"id":"guest-existing","name":"Legacy guest food","date":old,"meal":"lunch",
                            "calories":42,"protein":2,"carbohydrates":4,"fat":1}],
                "targets":{"calories":None,"protein":None,"carbohydrates":None,"fat":None}},
    ak:[{"id":"legacy-a","name":"Legacy account food","recordedOn":old,"meal":"lunch",
         "calories":42,"proteinGrams":2,"carbsGrams":4,"fatGrams":1}],
    bk:[{"id":"owner-b","name":"Owner B food","recordedOn":old,"meal":"lunch",
         "calories":65,"proteinGrams":2,"carbsGrams":4,"fatGrams":1}],
}

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),headless=True,args=["--no-sandbox"])
    for width in (320,393):
        c=browser.new_context(viewport={"width":width,"height":844},is_mobile=True,has_touch=True,device_scale_factor=2,timezone_id="America/Chicago")
        c.set_default_timeout(6000)
        external=[]
        def deny_external(route):
            if not route.request.url.startswith((base+"/","data:","blob:")):
                external.append(route.request.url.split("/",3)[2]);return route.abort()
            return route.continue_()
        c.route("**/*",deny_external)
        c.add_init_script("for (const [k,v] of Object.entries("+json.dumps(seed)+")) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v));")
        p=c.new_page()
        def go(path):p.goto(base+path,wait_until="domcontentloaded")
        def btn(name):return p.get_by_role("button",name=name,exact=True)
        def words(name):return p.get_by_text(name,exact=True)
        def tab(name):return p.get_by_role("tab",name=name,exact=True)
        def store(k):
            d=p.evaluate("k => JSON.parse(localStorage.getItem(k))",k)
            return d["entries"] if k==guest_key else d
        def only_row(k):
            rows=[row for row in store(k) if row["name"]==food]
            assert len(rows)==1,rows
            return rows[0]
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def signin(k):
            go("/sign-in")
            p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click()
            btn("Account menu").wait_for()
        def pick():
            btn("Log food for Lunch").click()
            expect(btn("Previous day")).to_be_disabled()
            p.get_by_label("Search food name, brand, or barcode",exact=True).fill("synthetic yogurt")
            btn("Search foods").click()
            p.get_by_role("button",name=re.compile("^Synthetic Yogurt")).click()
            p.get_by_label("Number of portions",exact=True).fill("1.5")
            btn("Add food to diary").click()
            expect(btn("Edit portion: "+food)).to_be_visible()
        def exercise(k,date_field):
            pick()
            row=only_row(k)
            assert row["portion"]["amount"]==1.5 and row["portion"]["label"]=="150 g" and row["calories"]==210
            assert row[date_field]==old and row["meal"]=="lunch"
            expect(words("1.5 × 150 g")).to_be_visible()
            check_width()
            p.reload()
            btn("Edit portion: "+food).click()
            field=p.get_by_label("Edited number of portions",exact=True)
            expect(field).to_have_value("1.5")
            expect(btn("Previous day")).to_be_disabled()
            field.fill("0");expect(btn("Save portion")).to_be_disabled()
            field.fill("1");btn("Save portion").click()
            expect(words("1 × 150 g")).to_be_visible()
            expect(btn("Previous day")).to_be_enabled()
            for amount,total in [("2",280),("1",140),(".5",70)]:
                btn("Edit portion: "+food).click()
                field.fill(amount)
                btn("Save portion").click()
                expect(btn("Cancel portion edit")).to_have_count(0)
                edited=only_row(k)
                assert edited["id"]==row["id"] and edited[date_field]==old and edited["meal"]=="lunch"
                assert edited["calories"]==total
            before=only_row(k)
            btn("Edit portion: "+food).click();field.fill("3");btn("Cancel portion edit").click()
            assert before==only_row(k)
            p.reload();expect(words("0.5 × 150 g")).to_be_visible()
            check_width()
        def stale_removed(k):
            btn("Edit portion: "+food).click()
            p.get_by_label("Edited number of portions",exact=True).fill("3")
            second=c.new_page()
            second.goto(base+"/food-log?day="+old,wait_until="domcontentloaded")
            second.evaluate("([k,n])=>{ const v=JSON.parse(localStorage.getItem(k)); const items=Array.isArray(v)?v:v.entries; const kept=items.filter(r=>r.name!==n); localStorage.setItem(k,JSON.stringify(Array.isArray(v)?kept:{...v,entries:kept})); }",[k,food])
            second.close()
            btn("Save portion").click()
            expect(btn("Cancel portion edit")).to_have_count(0)
            expect(btn("Previous day")).to_be_enabled()
            assert not any(row["name"]==food for row in store(k))
        go("/food-log?day="+old)
        expect(words("Legacy guest food")).to_be_visible()
        expect(btn("Edit portion: Legacy guest food")).to_have_count(0)
        exercise(guest_key,"date")
        stale_removed(guest_key)
        for name in ("Today","Training","Progress","Diary"):
            tab(name).click()
            expect(tab(name)).to_have_attribute("aria-selected","true")
            check_width()
        btn("Coach").click(); expect(btn("Sign in to use Coach")).to_be_visible(); btn("Close Coach").click()
        for label in ("Settings","Import history","Help"):
            btn("Account menu").click();btn(label).click()
            expect(p).to_have_url(re.compile("/guest-settings\\?section="))
            check_width()
        signin("a")
        go("/nutrition?day="+old)
        expect(words("Legacy account food")).to_be_visible()
        expect(btn("Edit portion: Legacy account food")).to_have_count(0)
        exercise(ak,"recordedOn")
        for name in ("Today","Training","Progress","Diary"):
            tab(name).click()
            expect(tab(name)).to_have_attribute("aria-selected","true")
            check_width()
        go("/nutrition?day="+old)
        btn("Edit portion: "+food).click()
        tab("Today").click()
        tab("Diary").click()
        expect(btn("Cancel portion edit")).to_have_count(0)
        expect(btn("Previous day")).to_be_enabled()
        go("/nutrition?day="+old);stale_removed(ak)
        btn("Open AI coach").click();expect(btn("Enable AI coach")).to_be_visible();btn("Close AI coach").click()
        for label,heading in (("Profile","Your profile"),("Settings","Settings"),("Import history","Import history"),("Help","PulsePilot help")):
            btn("Account menu").click();btn(label).click()
            expect(words(heading).first).to_be_visible()
            check_width()
        go("/nutrition?day="+old);pick()
        btn("Account menu").click();btn("Account").click()
        words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b")
        go("/nutrition?day="+old)
        expect(words("Owner B food")).to_be_visible()
        expect(words(food)).to_have_count(0)
        assert store(bk)==seed[bk]
        check_width()
        assert not external,external
        print(f"PASS {width}px: guest and signed-in tabs, historical Lunch 1.5 -> 1 -> 2 -> 1 -> .5, cancel, reload, legacy, owner switch, no external requests",flush=True)
        c.close()
    browser.close()
