"""Local-only 390px browser QA. Build with fictional Supabase URL at loopback port 19388."""
import base64
import datetime
import json
import io
import zipfile
from runpy import run_path
import os
import re
import sqlite3
import sys
import threading
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright

dist = Path(sys.argv[1]).resolve()
base = "http://127.0.0.1:19388"
ids = {k: '%s1111111-1111-4111-8111-111111111111' % i for k, i in (('a','1'),('b','2'))}
users = {k: {"id": uid, "email": k+"@example.invalid", "role":"authenticated", "aud":"authenticated", "app_metadata":{}, "user_metadata":{}} for k,uid in ids.items()}
def enc(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
jwt = {k:enc({"alg":"HS256","typ":"JWT"})+'.'+enc({"sub":u["id"],"aud":"authenticated","exp":int(time.time())+3600})+'.dGVzdA' for k,u in users.items()}

label_product = dict(fdcId=8109251, description="Synthetic Yogurt", brand="Fixture Foods",
                     barcode="012345678905", market="US", published="2026-01-01")

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw): super().__init__(*a, directory=str(dist), **kw)
    def path_only(self): return urlsplit(self.path).path
    def who(self): return next((k for k,val in jwt.items() if self.headers.get("Authorization") == "Bearer "+val),None)
    def send_json(self,obj,status=200):
        b=json.dumps(obj).encode()
        self.send_response(status); self.send_header("Content-Type","application/json")
        self.send_header("Cache-Control","no-store"); self.send_header("Content-Length",str(len(b))); self.end_headers()
        try: self.wfile.write(b)
        except BrokenPipeError: pass
    def do_GET(self):
        p=self.path_only()
        if p=="/auth/v1/user": return self.send_json(users.get(self.who()),200 if self.who() else 401)
        if p=="/rest/v1/user_profiles":
            k=self.who()
            return self.send_json({"id":ids[k],"full_name":"Synthetic Owner "+k.upper(),"age":35,"current_weight_lb":170,"goal":"general-health"} if k else {},200 if k else 401)
        if p=="/rest/v1/user_preferences":
            k=self.who()
            return self.send_json({"user_id":ids[k]} if k else {},200 if k else 401)
        if p=="/rest/v1/fitnotes_imports" and self.who():
            return self.send_json([{"id":"internal-receipt","source_filename":"Fictional legacy receipt.csv","imported_at":"2026-04-10T21:28:35Z","row_count":4922}])
        if p.startswith("/rest/v1/"): return self.send_json([])
        if p=="/api/owner-coach": return self.send_json({"enabled":False})
        if p in ("/sign-in","/today","/food-log","/progress","/settings","/nutrition","/insights","/guest","/guest-settings","/training","/check-ins"):
            self.path=p+".html"
        return super().do_GET()
    def do_POST(self):
        p=self.path_only()
        if p=="/auth/v1/token":
            body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            k=body.get("email","")[:1]
            if k not in jwt: return self.send_json({},401)
            return self.send_json({"access_token":jwt[k],"token_type":"bearer","expires_in":3600,"expires_at":int(time.time())+3600,"refresh_token":"fixture-only-"+k,"user":users[k]})
        if p=="/api/food-data":
            body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if body.get("action")=="search":
                return self.send_json({"products":[label_product]})
            if body.get("action")=="label" and body.get("fdcId")==label_product["fdcId"]:
                return self.send_json({"label":dict(label_product, serving="150 g", nutrients=dict(
                    calories=140,protein=11,carbohydrates=18,fat=2.5))})
            return self.send_json({},404)
        if p=="/auth/v1/logout": return self.send_json({})
        return self.send_json({},404)

srv=ThreadingHTTPServer(("127.0.0.1",19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
old=(today-datetime.timedelta(days=3)).isoformat()
past=(today-datetime.timedelta(days=10)).isoformat()

def g(id,name,d,kcal,p):
    return dict(id=id,name=name,date=d,calories=kcal,protein=p,carbohydrates=3,fat=1)
def a(row,meal):
    return dict(id=row["id"],name=row["name"],recordedOn=row["date"],meal=meal,calories=row["calories"],proteinGrams=row["protein"],carbsGrams=row["carbohydrates"],fatGrams=row["fat"])
seed={"pulsepilot.guest-food-diary.v1":{"entries":[g("g1","Guest oats",old,180,3),g("g2","Guest beans",old,130,9),g("g3","Guest earlier",past,70,1)],"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))},
      "pulsepilot.food-log":[a(g("x","Unowned secret fixture",old,1000,1),"lunch")]}
for k,entries in (
    ("a",[a(g("a1","Owner A beans",old,90,9),"lunch"),a(g("a2","Owner A berries",old,100,0),"breakfast"),a(g("a3","Owner A legacy",None,400,20),"snack")]),
    ("b",[a(g("b1","Owner B oats",old,160,5),"dinner")])
):
    seed["pulsepilot.account.v1."+ids[k]+".pulsepilot.food-log"]=entries

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM"),headless=True,args=["--no-sandbox"])
    c=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,device_scale_factor=2,timezone_id="America/Chicago")
    c.add_init_script("for (const [k,v] of Object.entries("+json.dumps(seed)+")) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v));")
    tab=c.new_page()
    def btn(name): return tab.get_by_role("button",name=name,exact=True)
    def open_settings():
        btn("Account menu").click()
        btn("Settings").click()
    def open_account():
        btn("Account menu").click()
        btn("Account").click()
    def words(value): return tab.get_by_text(value,exact=True)
    def chart(): return tab.get_by_role("heading",name="Nutrition report",exact=True)
    def go(page): tab.goto(base+page,wait_until="domcontentloaded")
    def local_state(): return tab.evaluate("(keys) => keys.map(k=>localStorage.getItem(k))",list(seed))
    go("/food-log?day="+old)
    before=local_state()
    btn("View nutrition report").click()
    chart().wait_for()
    expect(words("Logged total: 310 kcal")).to_be_visible()
    expect(tab.get_by_label("Period ending")).to_have_value(old)
    expect(btn("Guest oats, 180 kcal")).to_be_visible()
    expect(btn("Guest beans, 130 kcal")).to_be_visible()
    assert btn("Guest oats, 180 kcal").bounding_box()["y"] < btn("Guest beans, 130 kcal").bounding_box()["y"]
    btn("Protein").click()
    expect(words("Logged total: 12 g")).to_be_visible()
    assert btn("Guest beans, 9 g").bounding_box()["y"] < btn("Guest oats, 3 g").bounding_box()["y"]
    btn("Guest beans, 9 g").click()
    expect(btn("Guest beans, 9 g")).to_have_attribute("aria-expanded","true")
    btn("Day").click()
    expect(words("Logged total: 12 g")).to_be_visible()
    btn("7 days").click();btn("Previous period").click()
    expect(btn("Guest earlier, 1 g")).to_be_visible()
    expect(btn("Guest beans, 9 g")).to_have_count(0)
    btn("Fat").click()
    expect(words("Logged total: 1 g")).to_be_visible()
    expect(tab.get_by_text("Owner A beans",exact=True)).to_have_count(0)
    btn("Use light theme").click()
    expect(chart()).to_be_visible()
    assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert before==local_state()

    def signin(k):
        go("/sign-in")
        tab.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
        tab.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
        words("Sign in to PulsePilot").click()
        btn("Account menu").wait_for(timeout=10000)
    signin("a")
    tab.get_by_role("tab",name="Diary",exact=True).click()
    btn("View nutrition report").click()
    expect(words("Logged total: 190 kcal")).to_be_visible()
    expect(tab.get_by_text("1 older entry has no reliable date",exact=False)).to_be_visible()
    expect(tab.get_by_role("button",name="Owner A legacy, 400 kcal",exact=True)).to_have_count(0)
    expect(tab.get_by_text("Owner B oats",exact=True)).to_have_count(0)
    expect(tab.get_by_text("Guest oats",exact=True)).to_have_count(0)
    expect(tab.get_by_text("Unowned secret fixture",exact=True)).to_have_count(0)
    btn("Protein").click()
    btn("Owner A beans, 9 g").click()
    expect(tab.get_by_text("lunch · 9 g",exact=False)).to_be_visible()
    tab.get_by_label("Period ending").fill(past)
    expect(words("No foods logged in this period.")).to_be_visible()
    open_account()
    tab.get_by_text("Sign out",exact=True).click()
    tab.get_by_placeholder("you@example.com").wait_for(timeout=10000)
    signin("b")
    tab.get_by_role("tab",name="Progress",exact=True).click()
    expect(words("Logged total: 160 kcal")).to_be_visible()
    expect(tab.get_by_text("Owner A beans",exact=True)).to_have_count(0)
    expect(tab.get_by_text("Unowned secret fixture",exact=True)).to_have_count(0)
    tab.reload()
    expect(words("Logged total: 160 kcal")).to_be_visible()
    assert before==local_state()
    assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
    print("PASS: 390px guest, two owners, day/range, measured zero separation, ranked drilldown, read-only storage, responsive width")


    # Fresh guest and owner actions use a local, synthetic food label, never production data.
    names = ("Fixture Foods · Synthetic Yogurt", "Owner A manual", "Saved meal first", "Saved meal second")
    target = (today-datetime.timedelta(days=1)).isoformat()
    def lookup_and_apply():
        btn("Find packaged food").click()
        expect(btn("Previous day")).to_be_disabled()
        tab.get_by_label("Packaged food or brand",exact=True).fill("fixture yogurt")
        btn("Search USDA labels").click()
        tab.get_by_role("button",name="Synthetic Yogurt · Fixture Foods · US · UPC 012345678905",exact=True).click()
        tab.get_by_label("Label servings eaten",exact=True).fill("1.5")
        expect(words("210 kcal · 16.5 g protein · 27 g carbohydrates · 3.75 g fat for this portion")).to_be_visible()
        btn("Use label amounts in diary form").click()
        expect(tab.get_by_label("Food name",exact=True)).to_have_value(names[0])
    guest = "pulsepilot.guest-food-diary.v1"
    owner_a = "pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
    owner_b = "pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
    def stored(key):
        return tab.evaluate("(key) => JSON.parse(localStorage.getItem(key))",key)

    # Sign out, then verify guest writes touch only the guest ledger.
    open_account()
    words("Sign out").click()
    tab.get_by_placeholder("you@example.com").wait_for()
    go("/food-log?day="+target)
    btn("Log a food").click()
    btn("Lunch").click()
    lookup_and_apply()
    btn("Save food entry").click()
    expect(words("Food logged for this date.")).to_be_visible()
    expect(words("Lunch")).to_be_visible()
    row=stored(guest)["entries"][0]
    assert (row["name"],row["date"],row["meal"],row["calories"]) == (names[0],target,"lunch",210)
    assert stored(guest)["entries"][1:] == seed[guest]["entries"]
    assert stored(owner_a) == seed[owner_a]
    btn("Today").click()
    expect(words(names[0])).to_have_count(0)
    tab.reload()
    expect(words(names[0])).to_be_visible()

    # Add a fixture saved meal; ensure both entries survive as one batch on the chosen date.
    template = dict(id="fixture-meal",name="Fixture batch meal",meal="breakfast",
                    items=[a(g("x1",names[2],old,25,1),"breakfast"),a(g("x2",names[3],old,45,2),"breakfast")])
    key = "pulsepilot.account.v1."+ids["a"]+".pulsepilot.saved-meals"
    tab.evaluate("([k,v]) => localStorage.setItem(k, JSON.stringify(v))",[key,[template]])
    signin("a")
    tab.get_by_role("tab",name="Diary",exact=True).click()
    expect(tab.get_by_label("Choose diary date")).to_have_value(today.isoformat())
    tab.get_by_label("Choose diary date").fill(target)
    expect(btn("Today")).to_be_enabled()
    btn("Lunch").click()
    lookup_and_apply()
    expect(btn("Previous day")).to_be_disabled()
    btn("Add food entry").click()
    expect(tab.get_by_text("Saved to Lunch on",exact=False)).to_be_visible()
    assert tab.get_by_label("Choose diary date").input_value()==target
    row=stored(owner_a)[0]
    assert (row["name"],row["recordedOn"],row["meal"],row["calories"]) == (names[0],target,"lunch",210)
    assert stored(owner_a)[1:] == seed[owner_a]

    btn("Dinner").click()
    tab.get_by_label("Food name",exact=True).fill(names[1])
    tab.get_by_label("Food calories (kcal)",exact=True).fill("123")
    btn("Add food entry").click()
    expect(tab.get_by_text("Enter a name and all four amounts.",exact=False)).to_be_visible()
    assert len(stored(owner_a))==4
    for field,value in (("Food protein (g)","0"),("Food carbohydrates (g)","24"),("Food fat (g)","2")):
        tab.get_by_label(field,exact=True).fill(value)
    btn("Add food entry").click()
    expect(tab.get_by_text("Saved to Dinner on",exact=False)).to_be_visible()
    expect(btn("Add saved meal: Fixture batch meal")).to_have_count(0)
    btn("Saved foods, meals & recipes").click()
    btn("Add saved meal: Fixture batch meal").click()
    tab.wait_for_function("([k,date])=>JSON.parse(localStorage.getItem(k)).filter(row=>row.recordedOn===date).length===4",arg=[owner_a,target])
    actual=stored(owner_a)
    assert {row["name"] for row in actual if row.get("recordedOn")==target}==set(names)
    assert actual[-3:]==seed[owner_a] and stored(owner_b)==seed[owner_b]
    assert all(row["meal"]=="dinner" for row in actual if row["name"] in names[1:])
    expect(tab.get_by_label("Choose diary date")).to_have_value(target)
    btn("View nutrition report").click()
    expect(tab.get_by_label("Period ending")).to_have_value(target)
    btn("Day").click()
    expect(words("Logged total: 403 kcal")).to_be_visible()
    go("/nutrition?day="+target)
    expect(tab.get_by_text(names[1],exact=True)).to_be_visible()
    btn("Show entries without a usable date (1)").click()
    expect(words("Owner A legacy")).to_be_visible()
    btn("Today").click()
    expect(words(names[1])).to_have_count(0)
    assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
    open_account()
    words("Sign out").click()
    tab.get_by_placeholder("you@example.com").wait_for()
    signin("b")
    go("/nutrition?day="+target)
    expect(tab.get_by_text("No entries for this date.",exact=False)).to_be_visible()
    expect(words(names[0])).to_have_count(0)
    assert stored(owner_b)==seed[owner_b] and stored(guest)["entries"][0]["date"]==target
    print("PASS: guest and owner date/meal retained through name lookup, 1.5-serving preview and save; no unintended date writes; atomic template batch; reload and account separation")

    # Today shortcuts must reset stale destination dates on every tap. A locked entry keeps its original date.
    def dock(name): return tab.get_by_role("tab",name=name,exact=True)
    current = today.isoformat()
    for _ in range(2):
        dock("Diary").click()
        diary_date=tab.get_by_label("Choose diary date")
        diary_date.fill(target)
        expect(diary_date).to_have_value(target)
        dock("Today").click()
        btn("Open food diary").click()
        expect(diary_date).to_have_value(current)
        expect(btn("Saved foods, meals & recipes")).to_be_visible()
    dock("Training").click()
    btn("Previous workout date").click()
    expect(btn("Return to today’s workout")).not_to_have_text("TODAY")
    dock("Today").click()
    btn("Open training").click()
    expect(btn("Return to today’s workout")).to_have_text("TODAY")
    btn("Previous workout date").click()
    dock("Today").click()
    btn("Open training").click()
    expect(btn("Return to today’s workout")).to_have_text("TODAY")
    open_account()
    words("Sign out").click()
    tab.get_by_placeholder("you@example.com").wait_for()
    go("/")
    btn("Account menu").click()
    expect(btn("Sign in")).to_be_visible()
    assert urlsplit(tab.url).path == "/"
    expect(btn("Profile")).to_have_count(0)
    btn("Help").click()
    expect(words("Why are my workouts missing on another device?")).to_be_visible()
    btn("Account menu").click()
    btn("Settings").click()
    expect(tab.get_by_label("Choose history file",exact=True)).to_be_visible()
    assert urlsplit(tab.url).path == "/guest-settings"
    go("/")
    btn("Log food").click()
    expect(tab.get_by_text("Today · ",exact=False)).to_be_visible()
    btn("Previous day").click()
    expect(tab.get_by_text("Today · ",exact=False)).to_have_count(0)
    dock("Today").click()
    btn("Log food").click()
    expect(tab.get_by_text("Today · ",exact=False)).to_be_visible()
    btn("Lunch").click()
    expect(dock("Today")).to_be_disabled()
    btn("Clear food inputs").click()
    dock("Today").click()
    btn("Log exercise").click()
    btn("Back to workout log").click()
    expect(btn("Return to today’s workout")).to_have_text("Today")
    btn("Previous day").click()
    expect(btn("Return to today’s workout")).not_to_have_text("Today")
    dock("Today").click()
    btn("Log exercise").click()
    btn("Back to workout log").click()
    expect(btn("Return to today’s workout")).to_have_text("Today")
    print("PASS: Today opens correct diary/training dates repeatedly in both modes; guest date lock, one-tap signed diary tools")
    signin("b")

    # Settings is the single upload location in both modes.
    guest_sets = "pulsepilot.guest-workouts.v1"
    owner_b_sets = "pulsepilot.account.v1."+ids["b"]+".pulsepilot.strength-csv.v1"
    owner_a_sets = "pulsepilot.account.v1."+ids["a"]+".pulsepilot.strength-csv.v1"
    csv_date = (today-datetime.timedelta(days=2)).isoformat()
    csv_name = "Bench Press"
    csv_content = (f"Date,Exercise,Reps,Weight (lb),Notes\n{csv_date},{csv_name},7,115,synthetic import only\n"
                   f"{csv_date},{csv_name},7,115,intentional repeated set\n")
    def open_import(filename,blob,mode):
        chooser=tab.get_by_label("Choose history file",exact=True)
        expect(chooser).to_have_count(1)
        chooser.set_input_files({"name":filename,"mimeType":"text/csv","buffer":blob.encode()})
        if mode: tab.get_by_label("CSV history type",exact=True).select_option(mode)
        expect(tab.locator('input[type=file]')).to_have_count(1)
    def import_strength(ledger,check_before):
        open_import("workout.csv",csv_content,"strength")
        if tab.get_by_role("checkbox",name="This CSV contains completed sets",exact=True).count():
            tab.get_by_role("checkbox",name="This CSV contains completed sets",exact=True).click()
        btn("Preview standard workout CSV").click()
        expect(words("2 completed sets across 1 dates.")).to_be_visible()
        assert stored(ledger)==check_before
        btn("Import 2 completed sets").click()
        expect(words("Imported 2 completed sets on their original dates.")).to_be_visible()
        rows=stored(ledger)
        assert len(rows)==2 and all(row["date"]==csv_date and row["weight"]==115 and row["unit"]=="lb" for row in rows)
        open_import("same-workout.csv",csv_content,"strength")
        if tab.get_by_role("checkbox",name="This CSV contains completed sets",exact=True).count():
            tab.get_by_role("checkbox",name="This CSV contains completed sets",exact=True).click()
        btn("Preview standard workout CSV").click()
        expect(words("This export was already imported. Nothing was changed.")).to_be_visible()
        assert stored(ledger)==rows

    go("/settings")
    tab.get_by_role("heading",name="Import health & fitness history",exact=True).wait_for()
    assert stored(guest_sets) is None and stored(owner_a_sets) is None
    import_strength(owner_b_sets,None)
    assert stored(guest_sets) is None and stored(owner_a_sets) is None
    go("/training?date="+csv_date)
    expect(tab.locator('input[type=file]')).to_have_count(0)
    expect(tab.get_by_text("115 lb",exact=False).first).to_be_visible()
    go("/nutrition")
    expect(tab.locator('input[type=file]')).to_have_count(0)
    go("/settings")

    nutrition_csv = f"Date,Meal,Calories,Fat (g),Carbohydrates (g),Protein (g)\n{csv_date},Breakfast,350,10,32,16\n"
    before_b=stored(owner_b)
    open_import("Nutrition-Summary.csv",nutrition_csv,"meals")
    tab.get_by_label("Meal CSV date format").select_option("iso")
    btn("Preview meal totals").click()
    expect(words("1 meal totals ready to add; 0 already logged and skipped.")).to_be_visible()
    assert stored(owner_b)==before_b
    btn("Import 1 meal totals").click()
    expect(words("Imported 1 meal totals on their original dates.")).to_be_visible()
    meal_row=stored(owner_b)[0]
    assert (meal_row["recordedOn"],meal_row["meal"],meal_row["calories"]) == (csv_date,"breakfast",350)
    assert stored(owner_b)[1:]==before_b and stored(owner_a)==actual
    btn("Preview meal totals").click()
    expect(words("0 meal totals ready to add; 1 already logged and skipped.")).to_be_visible()
    expect(btn("Import 0 meal totals")).to_be_disabled()
    go("/nutrition?day="+csv_date)
    expect(words("Imported breakfast total")).to_be_visible()
    btn("View nutrition report").click()
    btn("Day").click()
    expect(words("Logged total: 350 kcal")).to_be_visible()
    expect(tab.get_by_role("button",name="Imported breakfast total, 350 kcal",exact=True)).to_have_count(0)
    expect(tab.get_by_text("Imported meal totals count in your chart",exact=False)).to_be_visible()
    go("/nutrition?day="+csv_date)
    tab.get_by_label("Food name",exact=True).fill("Would double count")
    tab.get_by_label("Food calories (kcal)",exact=True).fill("100")
    for field in ("Food protein (g)","Food carbohydrates (g)","Food fat (g)"):
        tab.get_by_label(field,exact=True).fill("1")
    btn("Add food entry").click()
    expect(tab.get_by_text("That meal already has an imported total.",exact=False)).to_be_visible()
    assert len(stored(owner_b))==len(before_b)+1
    btn("Cancel food entry").click()
    go("/settings")

    weights=f"Date,Weight (kg),Other measurement\n{csv_date},88.5,unimported\n"
    open_import("Progress.csv",weights,"weight")
    tab.get_by_label("Weight CSV date format").select_option("iso")
    tab.get_by_label("Weight CSV unit").select_option("lb")
    btn("Preview weight history").click()
    expect(words("The chosen unit doesn’t match the Weight column label.")).to_be_visible()
    tab.get_by_label("Weight CSV unit").select_option("kg")
    btn("Preview weight history").click()
    expect(words("1 weigh-ins ready to add; 0 duplicates skipped.")).to_be_visible()
    btn("Import 1 weigh-ins").click()
    expect(words("Imported 1 weigh-ins on their original dates.")).to_be_visible()
    go("/insights")
    expect(words("Imported weight history")).to_be_visible()
    expect(tab.get_by_text("· 88.5 kg",exact=False)).to_be_visible()
    go("/settings?section=profile")
    expect(tab.get_by_label("Current weight (lb)",exact=True)).to_have_value("170")
    open_account()
    words("Sign out").click()
    tab.get_by_placeholder("you@example.com").wait_for()

    go("/guest-settings")
    expect(tab.get_by_text("Live device sync is unavailable.",exact=False)).to_be_visible()
    import_strength(guest_sets,None)
    assert len(stored(owner_b_sets))==2 and stored(owner_a_sets) is None
    go("/guest?day="+csv_date)
    expect(tab.locator('input[type=file]')).to_have_count(0)
    expect(tab.get_by_text("115 lb",exact=False).first).to_be_visible()
    go("/food-log?day="+csv_date)
    expect(words("Imported breakfast total")).to_have_count(0)
    go("/progress")
    expect(words("Imported weight history")).to_have_count(0)
    go("/guest-settings")
    open_import("unsupported.unknown","bad bytes","")
    expect(tab.get_by_text("format isn’t supported",exact=False)).to_be_visible()
    print("PASS: one Settings picker, original strength dates, intentional repeated sets, no preview writes, guarded meal totals, dated weight and guest/account separation")

    csv_date = (today-datetime.timedelta(days=6)).isoformat()
    later = (today-datetime.timedelta(days=5)).isoformat()
    csv_old = (today-datetime.timedelta(days=3)).isoformat()
    def archive(entries):
        output=io.BytesIO()
        with zipfile.ZipFile(output,"w",zipfile.ZIP_DEFLATED) as handle:
            for name,content in entries: handle.writestr(name,content)
        return output.getvalue()
    bundle=archive([
       ("report1.csv",f"Date,Meal,Calories,Fat (g),Carbohydrates (g),Protein (g),Note\n{csv_date},Lunch,320,9,33,20,not stored\n{csv_old},Dinner,999,10,61,40,existing slot\n"),
       ("report2.csv",f"Date,Weight (lb),Neck (in)\n{csv_date},191.5,18\n"),
       ("report3.csv",f"Date,Exercise,Exercise Minutes,Steps\n{csv_date},Cycling,45,200\n{later},Fitbit Calorie Adjustment,30,8000\n"),
       ("Nutrition-Misleading-name.csv",f"Date,Vendor metric\n{csv_date},5\n"),
    ])
    def upload_archive(data,kind):
        chooser=tab.get_by_label("Choose history file",exact=True)
        expect(chooser).to_have_count(1)
        chooser.set_input_files({"name":"report-export.zip","mimeType":"application/zip","buffer":data})
        tab.get_by_label("ZIP history type",exact=True).select_option(kind)
    def review_report(label,member):
        btn(f"Review {label}: {member}.csv").click()
    go("/guest-settings")
    upload_archive(b"broken ZIP","reports")
    expect(tab.get_by_text("Unsupported or damaged history ZIP",exact=False)).to_be_visible()
    apple=run_path(str(Path(__file__).with_name("completed-activity-fixtures.py")))
    upload_archive(apple["apple_zip"](),"apple")
    expect(tab.get_by_text("1 new Apple Health sessions",exact=False)).to_be_visible()
    upload_archive(bundle,"reports")
    expect(tab.get_by_text("Nutrition-Misleading-name.csv · Unrecognized",exact=False)).to_be_visible()
    expect(words("Columns not imported: Note")).to_be_visible()
    expect(words("Columns not imported: Neck (in)")).to_be_visible()
    expect(words("Columns not imported: Steps")).to_be_visible()
    g_before=stored(guest)
    a_before=stored(owner_a)
    b_before=stored(owner_b)
    review_report("meal totals","report1")
    tab.get_by_label("Meal CSV date format").select_option("iso")
    btn("Preview meal totals").click()
    # The historical date with an unlabeled guest food is skipped conservatively.
    expect(words("1 meal totals ready to add; 1 already logged and skipped.")).to_be_visible()
    assert stored(guest)==g_before
    # Cancel by switching reports; previews must never persist.
    review_report("weigh-ins","report2")
    assert stored(guest)==g_before and stored(owner_a)==a_before and stored(owner_b)==b_before
    review_report("meal totals","report1")
    tab.get_by_label("Meal CSV date format").select_option("iso");btn("Preview meal totals").click()
    btn("Import 1 meal totals").click()
    expect(words("Imported 1 meal totals on their original dates.")).to_be_visible()
    assert stored(guest)["entries"][0]["date"]==csv_date
    assert stored(guest)["entries"][1:]==g_before["entries"]
    btn("Preview meal totals").click()
    expect(words("0 meal totals ready to add; 2 already logged and skipped.")).to_be_visible()
    assert stored(owner_a)==a_before and stored(owner_b)==b_before

    signin("a")
    go("/settings")
    upload_archive(bundle,"reports")
    review_report("weigh-ins","report2")
    tab.get_by_label("Weight CSV date format").select_option("iso")
    tab.get_by_label("Weight CSV unit").select_option("lb")
    btn("Preview weight history").click();btn("Import 1 weigh-ins").click()
    expect(words("Imported 1 weigh-ins on their original dates.")).to_be_visible()
    review_report("exercise summaries","report3")
    tab.get_by_label("Exercise CSV date format").select_option("iso")
    btn("Preview exercise summaries").click()
    expect(words("1 exercises ready; 0 already imported; 1 invalid or missing a dated activity and duration.")).to_be_visible()
    btn("Import 1 exercise summaries").click()
    expect(words("Imported 1 exercise summaries on their original dates.")).to_be_visible()
    owner_a_activity = "pulsepilot.account.v1."+ids["a"]+".pulsepilot.exercise-report-history.v1"
    assert [(r["date"],r["sport"],r["seconds"]) for r in stored(owner_a_activity)]==[(csv_date,"Cycling",2700)]
    btn("Preview exercise summaries").click()
    expect(btn("Import 0 exercise summaries")).to_be_disabled()
    go("/training?date="+csv_date)
    expect(tab.get_by_text("Cycling · 45 min",exact=False)).to_be_visible()
    tab.reload()
    expect(tab.get_by_text("Cycling · 45 min",exact=False)).to_be_visible()
    go("/insights")
    expect(tab.get_by_text("· 191.5 lb",exact=False)).to_be_visible()
    open_account();words("Sign out").click();tab.get_by_placeholder("you@example.com").wait_for()
    signin("b")
    go("/training?date="+csv_date)
    expect(tab.get_by_text("Cycling · 45 min",exact=False)).to_have_count(0)
    go("/insights")
    expect(tab.get_by_text("· 191.5 lb",exact=False)).to_have_count(0)
    assert stored(owner_b)==b_before and stored(owner_a)==a_before
    # On the public home (even with an existing signed-in session), the avatar opens a menu
    # in place and each item takes the user straight to the requested destination.
    go("/")
    btn("Account menu").click()
    expect(btn("Profile")).to_be_visible()
    assert urlsplit(tab.url).path == "/"
    btn("Profile").click()
    expect(words("Your profile")).to_be_visible()
    expect(tab.get_by_label("Full name",exact=True)).to_be_visible()
    expect(tab.get_by_label("Choose history file",exact=True)).to_have_count(0)
    btn("Account menu").click()
    btn("Account").click()
    expect(words("Your account")).to_be_visible()
    expect(words("Sign out")).to_be_visible()
    btn("Account menu").click()
    btn("Import history").click()
    expect(tab.get_by_label("Choose history file",exact=True)).to_be_visible()
    expect(tab.get_by_label("Full name",exact=True)).to_have_count(0)
    btn("Account menu").click()
    btn("Help").click()
    expect(words("Why are my workouts missing on another device?")).to_be_visible()
    btn("Account menu").click()
    btn("Dismiss account menu").click(position={"x":3,"y":330})
    expect(btn("Profile")).to_have_count(0)
    open_settings()
    expect(tab.get_by_role("heading",name="Apps & Devices")).to_be_visible()
    expect(tab.get_by_label("Choose history file",exact=True)).to_have_count(1)
    expect(btn("Save profile")).to_have_count(0)
    expect(tab.get_by_label("Full name",exact=True)).to_have_count(0)
    expect(tab.get_by_label("Age",exact=True)).to_have_count(0)
    expect(tab.get_by_label("Current weight (lb)",exact=True)).to_have_count(0)
    expect(words("Sign out")).to_have_count(0)
    print("PASS: already-signed-in root and account avatar menu; direct profile, account, import, help, settings")
    db=sqlite3.connect(":memory:")
    db.executescript("""
      PRAGMA user_version=22;
      CREATE TABLE training_log(_id INTEGER PRIMARY KEY,exercise_id INTEGER,date TEXT,metric_weight REAL,reps INTEGER,unit INTEGER,is_complete INTEGER,distance REAL,duration_seconds REAL);
      CREATE TABLE exercise(_id INTEGER PRIMARY KEY,name TEXT,category_id INTEGER,exercise_type_id INTEGER,weight_unit_id INTEGER);
      CREATE TABLE Category(_id INTEGER PRIMARY KEY,name TEXT);
      CREATE TABLE Comment(date TEXT,owner_type_id INTEGER,owner_id INTEGER,comment TEXT);
      CREATE TABLE WorkoutComment(date TEXT,comment TEXT);
      CREATE TABLE WorkoutTime(workout_date TEXT,start_date_time TEXT,end_date_time TEXT);
      INSERT INTO Category VALUES(1,'Legs');
      INSERT INTO exercise VALUES(1,'Fictional Squat',1,0,0);
    """)
    db.execute("INSERT INTO training_log VALUES(1,1,?,85,7,0,1,NULL,NULL)",(csv_date,))
    db.execute("INSERT INTO Comment VALUES(?,1,1,'Keep this set note')",(csv_date,))
    db.commit()
    tab.get_by_label("Choose history file",exact=True).set_input_files({"name":"fictional.fitnotes","mimeType":"application/octet-stream","buffer":db.serialize()})
    db.close()
    btn("Import native backup to original dates").click()
    expect(words("Imported 1 native backup sets on their original dates.")).to_be_visible()
    go("/training?date="+csv_date)
    btn("Calendar").click()
    tab.get_by_role("button",name=re.compile(r"^[1-9][0-9]* workouts?$")).click()
    tab.get_by_role("button",name=re.compile(r"^View workout on .*"+datetime.date.fromisoformat(csv_date).strftime("%b %-d")+r"\b")).click()
    btn("View Fictional Squat exercise overview").click()
    expect(tab.get_by_role("tab",name="History",exact=True)).to_be_visible()
    expect(words("Keep this set note")).to_be_visible()
    expect(words("85 kg")).to_be_visible()
    expect(words("7 reps")).to_be_visible()
    expect(tab.get_by_text("Imported backup",exact=False)).to_have_count(0)
    print("PASS: native workout history keeps weight, reps, and user notes without import labels")
    go("/check-ins")
    expect(words("No weekly strength check-in has been recorded yet.")).to_be_visible()
    expect(tab.get_by_text("You feel about the same.",exact=False)).to_have_count(0)
    save_check = tab.get_by_text("Save weekly check-in",exact=True).locator("..")
    expect(save_check).to_be_disabled()
    go("/settings")
    expect(tab.get_by_text("Live device sync is unavailable.",exact=False)).to_be_visible()
    expect(tab.get_by_text("Write-back supported",exact=False)).to_have_count(0)
    expect(tab.get_by_label("Choose history file",exact=True)).to_have_count(1)
    expect(words("Recent CSV summaries")).to_have_count(0)
    expect(words("Fictional legacy receipt.csv")).to_have_count(0)
    btn("View device availability").click()
    expect(btn("Garmin Connect")).to_be_visible()
    expect(words("Live sync unavailable")).to_be_visible()
    go("/today")
    expect(words("No water is logged today. Log a drink to see your progress.")).to_be_visible()
    expect(words("No water logged")).to_be_visible()
    expect(tab.get_by_text("Coach in the center of the bottom bar.",exact=False)).to_be_visible()
    plan_key="pulsepilot.account.v1."+ids["b"]+".pulsepilot.weekly-plan"
    prior_plan=stored(plan_key)
    tab.get_by_placeholder("Ask a question or request a change...").fill("Move Monday's workout to Tuesday")
    words("Preview plan change").click()
    expect(tab.get_by_text("Preview: Move",exact=False)).to_be_visible()
    assert stored(plan_key)==prior_plan
    words("Not now").click()
    expect(words("No problem. I left everything unchanged.")).to_be_visible()
    assert stored(plan_key)==prior_plan
    tab.get_by_placeholder("Ask a question or request a change...").fill("Move Monday's workout to Tuesday")
    words("Preview plan change").click()
    words("Make this change now").click()
    expect(words("Done. I made this change: Move planned workout to Tuesday.")).to_be_visible()
    moved = stored(plan_key)
    assert not next(day for day in moved if day["id"] == "mon")["exercises"]
    assert next(day for day in moved if day["id"] == "tue")["exercises"]
    assert stored("pulsepilot.account.v1."+ids["a"]+".pulsepilot.weekly-plan") is None
    print("PASS: guest and signed-in device states, unanswered check-ins, no invented hydration, preview does not write, confirmed move persists only for owner")
    print("PASS: ZIP workspace destinations, no preview writes, malformed and unknown files, Apple ZIP, separate confirmations, persisted original dates, and owner isolation")
