"""Local-only 390px browser QA. Build with fictional Supabase URL at loopback port 19388."""
import base64
import datetime
import json
import os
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
        if p.startswith("/rest/v1/"): return self.send_json([])
        if p=="/api/owner-coach": return self.send_json({"enabled":False})
        if p in ("/sign-in","/today","/food-log","/progress","/settings","/nutrition","/insights","/guest","/guest-settings"):
            self.path=p+".html"
        return super().do_GET()
    def do_POST(self):
        p=self.path_only()
        if p=="/auth/v1/token":
            body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            k=body.get("email","")[:1]
            if k not in jwt: return self.send_json({},401)
            return self.send_json({"access_token":jwt[k],"token_type":"bearer","expires_in":3600,"expires_at":int(time.time())+3600,"refresh_token":"fixture-only-"+k,"user":users[k]})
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
        btn("Account settings").wait_for(timeout=10000)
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
    btn("Account settings").click()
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
