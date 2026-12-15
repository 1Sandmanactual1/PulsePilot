"""Local-only FitNotes interaction checks at phone width. No real accounts or data."""
import base64
import datetime
import json
import os
import re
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
        if p=="/auth/v1/logout": return self.send_json({})
        return self.send_json({},404)

srv=ThreadingHTTPServer(("127.0.0.1",19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
date=datetime.datetime.now(ZoneInfo("America/Chicago")).date().isoformat()
earlier=(datetime.date.fromisoformat(date)-datetime.timedelta(days=7)).isoformat()
owner=ids['a']
exercise='Flat Barbell Bench Press'
exercise_id='barbell-bench-press'
plan=[{"weightLb":100+i*5,"reps":8} for i in range(4)]
ledger_key="pulsepilot.manual-sets.v1."+owner
seed={
 "pulsepilot.training-days.v1."+owner: {date:[{
   "id":"plan-exercise","exerciseName":exercise,"category":"Chest","reps":"8","sets":4,"weightLb":0,"routineSets":plan
 }]},
 ledger_key: {
   earlier+"::"+exercise:[{"id":"previous","weightLb":95,"reps":8,"completed":True}]
 },
 "pulsepilot.timed-sets.v1.account%3A"+owner: {earlier+"::Running (Outdoor)":[{"id":"timed-before","seconds":300,"meters":1000,"complete":True}]},
 "pulsepilot.guest-workouts.v1":[{"id":f"g{i}","exerciseId":exercise_id,"date":date,"weight":100+i*5,"unit":"lb","reps":8,"completed":i==0} for i in range(4)]+[{"id":"guest-history-old","exerciseId":exercise_id,"date":earlier,"weight":72.5,"unit":"kg","reps":6,"completed":True}]
}
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--no-sandbox"])
 context=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="America/Chicago")
 context.add_init_script("for(const [k,v] of Object.entries("+json.dumps(seed)+"))if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(v));")
 page=context.new_page()
 def btn(name):return page.get_by_role("tab" if name in ("Track","History","Graph") else "button",name=name,exact=True)
 def ring(done):return page.get_by_role("progressbar",name=f"{done} of 4 sets complete",exact=True)
 def check(i):return page.get_by_role("checkbox",name=f"Complete set {i}",exact=True)
 def go(path):page.goto(base+path,wait_until="domcontentloaded")
 go("/sign-in")
 page.get_by_placeholder("you@example.com").fill("a@example.invalid")
 page.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
 page.get_by_text("Sign in to PulsePilot",exact=True).click()
 btn("Account menu").wait_for()
 go("/training?date="+date)
 expect(ring(0)).to_be_visible()
 def enable_auto():
  btn("Workout options").click();btn("Time Workout").click()
  setting=page.get_by_role("checkbox",name="Auto-start on first completed strength set")
  expect(setting).not_to_be_checked();setting.click();expect(setting).to_be_checked();btn("Cancel").click()
 account_clock="pulsepilot.workout-clock.v1.account:"+owner
 guest_clock="pulsepilot.workout-clock.v1.guest"
 enable_auto()
 page.get_by_text(exercise,exact=True).click()
 expect(btn("Track")).to_have_attribute("aria-selected","true")
 for i in range(1,5): expect(check(i)).not_to_be_checked()
 # Out-of-order completion and an edit on a different slot must not renumber or complete it.
 check(3).click()
 expect(check(3)).to_be_checked()
 page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).active!==null",arg=account_clock)
 assert page.evaluate("k=>localStorage.getItem(k)",guest_clock) is None
 expect(check(1)).not_to_be_checked()
 btn("Edit set 2").click()
 expect(page.get_by_label("Weight",exact=True)).to_have_value("105")
 page.get_by_label("Reps",exact=True).fill("9")
 btn("Update set").click()
 expect(check(2)).not_to_be_checked()
 expect(page.get_by_text("9 reps",exact=True)).to_be_visible()
 btn("History").click()
 expect(btn("Track")).to_be_visible()
 expect(btn("History")).to_have_attribute("aria-selected","true")
 expect(page.get_by_label("110 lb × 8 reps",exact=True)).to_be_visible()
 expect(page.get_by_label("105 lb × 9 reps",exact=True)).to_have_count(0)
 btn("Graph").click()
 expect(btn("Graph")).to_have_attribute("aria-selected","true")
 page.get_by_role("button",name=re.compile("^Graph metric:")).click()
 btn("Max Reps").click()
 expect(page.get_by_label("Max Reps chart",exact=True)).to_be_visible()
 btn("Graph options").click()
 page.get_by_role("checkbox",name="Trend Line",exact=True).click()
 btn("Graph options").click()
 expect(page.get_by_role("checkbox",name="Trend Line",exact=True)).to_be_checked()
 page.get_by_role("checkbox",name="Y-Axis From 0",exact=True).click()
 btn("Graph options").click()
 btn("Custom Date").click()
 page.get_by_label("Start date",exact=True).fill(earlier)
 page.get_by_label("End date",exact=True).fill(earlier)
 btn("Apply dates").click()
 expect(btn("View source workout")).to_contain_text("8 reps")
 btn("View source workout").click()
 btn("Back").click()
 expect(btn("Graph metric: Max Reps")).to_be_visible()
 btn("Graph options").click()
 expect(page.get_by_role("checkbox",name="Trend Line",exact=True)).to_be_checked()
 btn("Dismiss graph menu").click(position={"x":4,"y":7})
 btn("Track").click()
 expect(check(3)).to_be_checked()
 expect(check(2)).not_to_be_checked()
 go("/training?date="+date)
 expect(ring(1)).to_be_visible()
 btn("Workout options").click()
 for name in ("Comment Workout","Time Workout","Share Workout","Body Tracker","Analysis"):
  expect(btn(name)).to_be_visible()
 btn("Comment Workout").click()
 page.get_by_label("Workout comment",exact=True).fill("Private fictional workout note")
 btn("Save workout comment").click()
 page.reload()
 expect(page.get_by_text("Private fictional workout note",exact=True)).to_be_visible()
 expect(ring(1)).to_be_visible()
 assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
 print("PASS: signed-in four-slot ring, out-of-order completion, independent edits, persistent tabs, metric dropdown, graph options, date range, day menu and saved workout note")
 page.evaluate("k=>localStorage.removeItem(k)",account_clock)
 page.evaluate("d=>{const k='pulsepilot.guest-workouts.v1';const rows=JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(rows.map(r=>r.date===d?{...r,completed:false}:r)));}",date)
 go("/guest?day="+date)
 expect(ring(0)).to_be_visible()
 enable_auto()
 page.get_by_role("button",name=re.compile("Bench Press",re.I)).first.click()
 expect(check(1)).not_to_be_checked()
 check(1).click()
 page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).active!==null",arg=guest_clock)
 started=page.evaluate("k=>JSON.parse(localStorage.getItem(k)).active.startMs",guest_clock)
 expect(check(2)).not_to_be_checked()
 check(2).click()
 expect(check(2)).to_be_checked()
 btn("Graph").click()
 expect(btn("Graph options")).to_be_visible()
 btn("Track").click()
 expect(check(2)).to_be_checked()
 go("/guest?day="+date)
 expect(ring(2)).to_be_visible()
 assert page.evaluate("k=>JSON.parse(localStorage.getItem(k)).active.startMs",guest_clock)==started
 page.evaluate("k=>localStorage.removeItem(k)",guest_clock)
 print("PASS: guest completion and shared Graph and Track navigation; guest and signed-in Auto Start opt-in and first completion")
 # Native backups: the same exercise card opens editable Track for both account scopes.
 import sqlite3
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
  INSERT INTO exercise VALUES(1,'Fictional Native Squat',1,0,0);
 """)
 db.executemany("INSERT INTO training_log VALUES(?,1,?,85,7,0,1,NULL,NULL)",[(101,earlier),(102,earlier)])
 db.execute("INSERT INTO Comment VALUES(?,1,101,'Original note survives')",(earlier,))
 db.commit();data=db.serialize();db.close()
 payload={"name":"synthetic-native.fitnotes","mimeType":"application/octet-stream","buffer":data}
 def import_native(settings):
  go(settings)
  page.get_by_label("Choose history file",exact=True).set_input_files(payload)
  btn("Import native backup to original dates").click()
  expect(page.get_by_text("Imported 2 native backup sets on their original dates.",exact=True)).to_be_visible()
 def read(key):return page.evaluate("(key)=>localStorage.getItem(key)",key)
 owner_native="pulsepilot.fitnotes-native.v1.owner."+owner
 guest_native="pulsepilot.fitnotes-native.v1.guest"
 import_native("/settings"); raw_owner=read(owner_native); assert raw_owner
 go("/training?date="+earlier);btn("Fictional Native Squat").click()
 expect(check(1)).to_be_checked();expect(check(2)).to_be_checked()
 btn("Edit set 2").click();page.get_by_label("Weight",exact=True).fill("87.5")
 page.get_by_label("Reps",exact=True).fill("8");btn("Update set").click()
 expect(page.get_by_text("87.5 kg · 8 reps",exact=True)).to_be_visible()
 expect(check(2)).to_be_checked()
 check(1).click();expect(check(1)).not_to_be_checked()
 btn("History").click();expect(page.get_by_text("87.5 kg",exact=True)).to_be_visible()
 expect(page.get_by_text("85 kg",exact=True)).to_have_count(0)
 btn("Graph").click();page.get_by_role("button",name=re.compile("^Graph metric:")).click();btn("Max Weight").click()
 expect(btn("View source workout")).to_contain_text("87.5 kg")
 go("/training?date="+earlier);btn("Fictional Native Squat").click()
 expect(check(1)).not_to_be_checked();expect(check(2)).to_be_checked()
 expect(page.get_by_text("85 kg · 7 reps · Original note survives",exact=True)).to_be_visible()
 assert read(owner_native)==raw_owner and read(guest_native) is None
 import_native("/guest-settings");raw_guest=read(guest_native);assert raw_guest
 go("/guest?day="+earlier);btn("Review imported Fictional Native Squat").click()
 expect(check(1)).to_be_checked();btn("Edit set 1").click()
 page.get_by_label("Weight",exact=True).fill("42.25");btn("Update set").click()
 expect(page.get_by_text("42.25 kg · 7 reps · Original note survives",exact=True)).to_be_visible()
 assert read(guest_native)==raw_guest and read(owner_native)==raw_owner
 go("/training?date="+earlier);btn("Fictional Native Squat").click()
 expect(page.get_by_text("87.5 kg · 8 reps",exact=True)).to_be_visible()
 expect(page.get_by_text("42.25 kg",exact=False)).to_have_count(0)
 print("PASS: signed-in and guest native set edits, independent completion, unit and note preservation, effective History and Graph, unmodified backups and account isolation")
 # Distance/time comes from exercise type, not the fact that the library category is Cardio.
 def cardio_entry(path):
  go(path)
  btn("Add Exercise").click()
  btn("Cardio").click()
  if path.startswith("/guest"):
   page.get_by_label("Search exercises",exact=True).fill("Running (Outdoor)")
  btn("Running (Outdoor)").click()
  expect(page.get_by_label("Time",exact=True)).to_be_visible()
  expect(page.get_by_label("Distance",exact=True)).to_be_visible()
  expect(page.get_by_label("Reps",exact=True)).to_have_count(0)
 def timed_set(miles,when):
  page.get_by_label("Distance",exact=True).fill(miles)
  page.get_by_label("Time",exact=True).fill(when)
  btn("Save set").click()
 def timed_check(i):
  return page.get_by_role("checkbox",name=f"Complete set {i}",exact=True)
 cardio_entry("/training?date="+date)
 timed_set("0.75","7:30")
 timed_set("1.25","12:00")
 btn("Edit set 1").click()
 page.get_by_label("Time",exact=True).fill("7:40");btn("Update set").click()
 expect(timed_check(1)).not_to_be_checked()
 timed_check(2).click()
 expect(timed_check(2)).to_be_checked()
 btn("History").click()
 expect(btn("Graph")).to_be_visible()
 btn("Graph").click()
 expect(btn("Graph options")).to_be_visible()
 go("/training?date="+date)
 expect(page.get_by_role("progressbar",name="1 of 2 sets complete")).to_be_visible()
 btn("Running (Outdoor)").click()
 expect(page.get_by_text("7:40",exact=True)).to_be_visible()
 expect(timed_check(2)).to_be_checked()
 cardio_entry("/guest?day="+date)
 expect(page.get_by_text("7:40",exact=True)).to_have_count(0)
 timed_set("2","16:00")
 timed_check(1).click()
 expect(timed_check(1)).to_be_checked()
 btn("Graph").click()
 expect(btn("Graph options")).to_be_visible()
 go("/guest?day="+date)
 expect(page.get_by_role("progressbar",name="1 of 1 sets complete")).to_be_visible()
 btn("Running (Outdoor)").click()
 expect(page.get_by_text("16:00",exact=True)).to_be_visible()
 print("PASS: typed cardio Track, separate intervals and completion, dated cards, Graph and signed/guest isolation")
 # History rows and date headers open different detail views.
 from zoneinfo import ZoneInfo
 def history_date(day):
  # Use visible route ground truth: the date button has an accessible qualifier.
  date_result=page.get_by_role("button",name=re.compile(r"^Workout details on "))
  return date_result.last
 def training_strength(path,role):
  go(path)
  if role=="guest":
   page.get_by_role("button",name=re.compile("Bench Press",re.I)).first.click()
  else:
   btn(exercise).click()
  btn("History").click()
 training_strength("/training?date="+date,"account")
 history_date(earlier).click()
 expect(page.get_by_role("heading",name="Workout Details")).to_be_visible()
 expect(btn("View Workout")).to_be_visible()
 expect(btn("Edit Sets")).to_be_visible()
 btn("Copy Sets").click()
 expect(btn("Copy Selected Sets")).to_be_disabled()
 page.get_by_role("checkbox",name="Select set 1",exact=True).click()
 btn("Copy Selected Sets").click()
 expect(page.get_by_text("Set copied to the current workout.",exact=True)).to_be_visible()
 btn("Close").click()
 page.get_by_role("button",name="95 lb × 8 reps",exact=True).click()
 expect(page.get_by_text("Estimated 1RM",exact=True)).to_be_visible()
 btn("Edit Set").click()
 page.get_by_label("Weight",exact=True).fill("97")
 btn("Update set").click()
 expect(page.get_by_text("Set updated.",exact=True)).to_be_visible()
 btn("Close").click()
 expect(page.get_by_role("button",name="97 lb × 8 reps",exact=True)).to_be_visible()
 btn("Track").click()
 expect(page.get_by_text("95.0 lbs",exact=True)).to_be_visible()
 # Guest History uses the same interactions but preserves its actual kg and its separate ledger.
 training_strength("/guest?day="+date,"guest")
 page.get_by_role("button",name="72.5 kg × 6 reps",exact=True).click()
 btn("Copy Set").click()
 btn("Copy to Current Workout").click()
 expect(page.get_by_text("Set copied to the current workout.",exact=True)).to_be_visible()
 btn("Edit Set").click()
 page.get_by_label("Weight",exact=True).fill("75")
 btn("Update set").click()
 expect(page.get_by_text("Set updated.",exact=True)).to_be_visible()
 btn("Close").click()
 expect(page.get_by_role("button",name="75 kg × 6 reps",exact=True)).to_be_visible()
 btn("Track").click()
 expect(page.get_by_role("button",name="Edit set 5",exact=True)).to_contain_text("72.5 kg × 6 reps")
 expect(check(5)).not_to_be_checked()
 assert read(owner_native)==raw_owner and read(guest_native)==raw_guest
 print("PASS: History date and set details, copy only checked choices, source stays dated, signed-in edits and guest kg isolation")
 go("/training?date="+date);btn("Running (Outdoor)").click();btn("History").click()
 page.get_by_role("button",name="5 min × 1 km",exact=True).click()
 expect(page.get_by_text("Speed",exact=True)).to_be_visible()
 expect(page.get_by_text("Pace",exact=True)).to_be_visible()
 btn("Copy Set").click();btn("Copy to Current Workout").click()
 expect(page.get_by_text("Set copied to the current workout.",exact=True)).to_be_visible()
 btn("Edit Set").click()
 page.get_by_label("Time",exact=True).fill("5:10")
 btn("Update set").click()
 expect(page.get_by_text("Set updated.",exact=True)).to_be_visible()
 btn("Close").click()
 expect(page.get_by_role("button",name="5.17 min × 1 km",exact=True)).to_be_visible()
 btn("Track").click()
 expect(page.get_by_text("5:00",exact=True)).to_be_visible()
 expect(timed_check(3)).not_to_be_checked()
 print("PASS: timed History speed and pace, editing by stable ID, and unchecked copy to current date")
 # Whole-workout copy: one dated destination, per-exercise and per-set selections,
 # optional edits in the copy dialog, and unchanged source on cancel or save.
 target=(datetime.date.fromisoformat(date)-datetime.timedelta(days=1)).isoformat()
 def copy_date(source,month=False):
  label=datetime.date.fromisoformat(source)
  if not month: btn("List").click()
  elif source[:7]!=target[:7]: btn("Previous month").click()
  match=re.compile((r"^View .*" if month else r"^View workout on .*")+label.strftime("%b")+r"\w* "+str(label.day)+(r".*, workout$" if month else r"(?:,|\b)"))
  page.get_by_role("button",name=match).first.click()
  expect(page.get_by_role("heading",name="Copy Workout",exact=True)).to_be_visible()
 def copy_checkbox(name):return page.get_by_role("checkbox",name=name,exact=True)
 go("/training?date="+target)
 btn("Copy Previous Workout").click()
 copy_date(earlier,month=True)
 expect(copy_checkbox(exercise+" set 1")).to_be_checked()
 btn("Cancel").click()
 expect(btn("List")).to_be_visible()
 btn("Back to Training").click()
 assert target not in json.loads(read("pulsepilot.training-days.v1."+owner))
 btn("Copy Previous Workout").click();copy_date(earlier)
 copy_checkbox("Fictional Native Squat").click()
 expect(copy_checkbox("Fictional Native Squat set 1")).not_to_be_checked()
 btn("Edit").click()
 page.get_by_label(exercise+" set 1 Reps",exact=True).fill("11")
 page.get_by_label("Running (Outdoor) set 1 Time",exact=True).fill("6:50")
 btn("Copy").click()
 expect(page.get_by_text("Workout copied. Sets are not marked complete.",exact=True)).to_be_visible()
 written=json.loads(read("pulsepilot.training-days.v1."+owner))[target]
 assert {r["exerciseName"] for r in written}=={exercise,"Running (Outdoor)"},written
 assert next(r for r in written if r["exerciseName"]==exercise)["copiedSets"][0]["reps"]==11
 timed=next(r for r in written if r["exerciseName"]=="Running (Outdoor)")["copiedTimed"][0]
 assert timed["seconds"]==410 and timed["meters"]==1000 and timed["complete"] is False,timed
 assert json.loads(read(ledger_key))[earlier+"::"+exercise][0]["reps"]==8
 go("/training?date="+target);btn("Running (Outdoor)").click()
 expect(page.get_by_text("6:50",exact=True)).to_be_visible()
 expect(timed_check(1)).not_to_be_checked()
 timed_check(1).click();expect(timed_check(1)).to_be_checked()
 go("/training?date="+target);btn("Running (Outdoor)").click();expect(timed_check(1)).to_be_checked()
 assert read(owner_native)==raw_owner
 guest_name="Barbell Bench Press"
 go("/guest?day="+date);btn(guest_name).click()
 if not check(1).is_checked(): check(1).click()
 expect(check(1)).to_be_checked()
 go("/guest?day="+target);btn("Copy Previous Workout").click();copy_date(date)
 expect(copy_checkbox(guest_name+" set 1")).to_be_checked()
 expect(copy_checkbox("Running (Outdoor) set 1")).to_be_checked()
 copy_checkbox(guest_name+" set 1").click()
 btn("Copy").click()
 expect(page.get_by_text("Workout copied. Sets are not marked complete.",exact=True)).to_be_visible()
 guest_copy=json.loads(read("pulsepilot.guest-training-layout.v1"))["copied"][target]
 assert guest_copy["barbell-bench-press"]["sets"]==[{"weight":105,"unit":"lb","reps":8}],guest_copy
 guest_run=guest_copy["running-outdoor"]["timed"][0]
 assert guest_run["seconds"]==960 and guest_run["complete"] is False,guest_run
 go("/guest?day="+target);btn("Running (Outdoor)").click()
 expect(page.get_by_text("16:00",exact=True)).to_be_visible()
 expect(timed_check(1)).not_to_be_checked()
 assert read(guest_native)==raw_guest
 print("PASS: Copy Workout calendar, cancel, mixed and selected sets, optional edit, dated persistence, isolation and completion")
 # The dedicated Body Tracker must never bounce a dated workout into generic Progress.
 def open_body(route):
  go(route)
  btn("Workout options").click()
  btn("Body Tracker").click()
  expect(page.get_by_role("heading",name="Body Tracker",exact=True)).to_be_visible()
 def body_track():
  expect(btn("Body Weight")).to_be_visible();expect(btn("Body Fat")).to_be_visible()
 def body_fat(value):
  btn("Body Fat").click()
  expect(page.get_by_label("Date (YYYY-MM-DD)",exact=True)).to_have_value(target)
  page.get_by_label("Time (HH:MM)",exact=True).fill("08:15")
  page.get_by_label("Value (%)",exact=True).fill(value)
  page.get_by_label("Comment",exact=True).fill("Fictional training QA")
  btn("Save").click()
 open_body("/training?date="+target);body_track();body_fat("21.5")
 btn("Body Weight").click()
 page.get_by_label("Value (lb)",exact=True).fill("176")
 btn("Save").click()
 btn("History").click()
 expect(btn("Body Fat · 21.5 %")).to_be_visible()
 btn("Graph").click();btn("Body Weight").click();btn("Body Fat").click()
 assert page.locator("svg polyline").count()>=1
 btn("History").click()
 expect(btn("Body Weight · 176 lb")).to_have_count(0)
 btn("Measurements").click()
 track=page.get_by_role("checkbox",name="Track Body Fat",exact=True)
 expect(track).to_be_checked();track.click();expect(track).not_to_be_checked()
 btn("Back").click()
 expect(btn("All measurements")).to_be_visible()
 expect(btn("Body Weight · 176 lb")).to_be_visible()
 expect(btn("Body Fat · 21.5 %")).to_have_count(0)
 btn("Measurements").click();track.click();expect(track).to_be_checked()
 btn("Back").click()
 expect(btn("Body Fat · 21.5 %")).to_be_visible()
 btn("Back to Training").click()
 expect(btn("Return to today’s workout")).not_to_contain_text("TODAY")
 open_body("/guest?day="+target);body_track();btn("History").click()
 expect(btn("Body Fat · 21.5 %")).to_have_count(0)
 btn("Track").click();body_fat("25")
 btn("History").click();expect(btn("Body Fat · 25 %")).to_be_visible()
 open_body("/training?date="+target);btn("History").click()
 expect(btn("Body Fat · 21.5 %")).to_be_visible()
 expect(btn("Body Fat · 25 %")).to_have_count(0)
 print("PASS: Body Tracker opens from dated Training, guest and signed entries stay isolated, disable/re-enable keeps observations")
 # Analysis is a separate destination with read-only aggregates and an exercise drilldown.
 def analysis(route):
  go(route)
  btn("Workout options").click()
  btn("Analysis").click()
  expect(page.get_by_role("heading",name="Analysis",exact=True)).to_be_visible()
 def atab(label):return page.get_by_role("tab",name=label,exact=True)
 analysis("/training?date="+target)
 expect(atab("Breakdown")).to_have_attribute("aria-selected","true")
 atab("Yearly").click()
 expect(page.get_by_text("Workouts by year",exact=True)).to_be_visible()
 btn("All Categories").click();btn("Chest").click()
 btn("All Exercises").click();btn(exercise).click()
 btn("Workouts").click();btn("Volume").click()
 expect(page.get_by_text("Volume by year",exact=True)).to_be_visible()
 btn("kg").click()
 expect(page.get_by_label(re.compile(r"^\d{4}: .+ kg$"))).to_have_count(1)
 atab("Breakdown").click()
 btn("Month").click();btn("Year").click()
 page.get_by_role("button",name=exercise,exact=True).last.click()
 expect(btn("History")).to_have_attribute("aria-selected","true")
 btn("Back to Analysis").click()
 expect(atab("Breakdown")).to_have_attribute("aria-selected","true")
 expect(btn("Year")).to_be_visible()
 expect(btn("Chest")).to_be_visible()
 btn("Back to Training").click()
 expect(btn("Return to today’s workout")).not_to_contain_text("TODAY")
 analysis("/guest?day="+target)
 atab("Yearly").click()
 expect(page.get_by_text("Workouts by year",exact=True)).to_be_visible()
 btn("All Exercises").click()
 expect(btn(exercise)).to_have_count(0)
 expect(btn(guest_name)).to_be_visible()
 print("PASS: dedicated Analysis, Yearly filter/units, Breakdown history and preserved date, guest separation")
 # Time Workout is separate from the per-set rest timer and persists across dates and reloads.
 def workout_clock_options():
  btn("Workout options").click()
  btn("Time Workout").click()
  expect(page.get_by_role("heading",name="Time Workout",exact=True)).to_be_visible()
 def timebox(name):return page.get_by_label(name,exact=True)
 go("/training?date="+target);workout_clock_options()
 timebox("Start time").fill("23:50");timebox("End time").fill("00:15")
 expect(btn("Save workout times")).to_be_disabled()
 page.get_by_role("checkbox",name="End time is next day",exact=True).click()
 expect(page.get_by_text("Duration: 00:25:00",exact=True)).to_be_visible()
 btn("Save workout times").click()
 expect(page.get_by_text("Workout duration: 00:25:00",exact=True)).to_be_visible()
 go("/training?date="+target)
 expect(page.get_by_text("Workout duration: 00:25:00",exact=True)).to_be_visible()
 btn("Calendar").click()
 td=datetime.date.fromisoformat(target)
 page.get_by_role("button",name=re.compile(r"^View .*"+td.strftime("%b")+r"\w* "+str(td.day)+r"(?:,|\b)")).first.click()
 expect(page.get_by_text("Workout duration: 00:25:00",exact=True)).to_be_visible()
 go("/training?date="+date);workout_clock_options()
 btn("Start workout timer").click()
 expect(btn("Stop workout timer")).to_be_visible()
 btn("Done").click()
 expect(page.get_by_text(re.compile(r"^Workout timer running:"))).to_be_visible()
 go("/training?date="+target);workout_clock_options()
 expect(page.get_by_text(re.compile(r"^A timer is active on"))).to_be_visible()
 go("/training?date="+date);workout_clock_options()
 expect(btn("Stop workout timer")).to_be_visible()
 btn("Stop workout timer").click()
 expect(page.get_by_text(re.compile(r"^Workout duration:"))).to_be_visible()
 go("/guest?day="+target);workout_clock_options()
 expect(timebox("Start time")).to_have_value("")
 expect(timebox("End time")).to_have_value("")
 timebox("Start time").fill("08:00");timebox("End time").fill("08:42")
 btn("Save workout times").click()
 expect(page.get_by_text("Workout duration: 00:42:00",exact=True)).to_be_visible()
 go("/guest?day="+target)
 expect(page.get_by_text("Workout duration: 00:42:00",exact=True)).to_be_visible()
 go("/training?date="+target)
 expect(page.get_by_text("Workout duration: 00:25:00",exact=True)).to_be_visible()
 print("PASS: workout timer across day changes and reload, manual midnight duration and calendar readback, guest/account separation")
 # Duration is based on the appropriate scope's saved workout clock, not sets.
 analysis("/training?date="+target)
 atab("Duration").click()
 expect(page.get_by_text("00:25:00",exact=True)).to_be_visible()
 expect(page.get_by_text("00:42:00",exact=True)).to_have_count(0)
 analysis("/guest?day="+target)
 atab("Duration").click()
 expect(page.get_by_text("00:42:00",exact=True)).to_be_visible()
 btn("Weekly Totals").click()
 expect(page.get_by_text(re.compile(r"Week of .*00:42:00 · 1 timed workout"))).to_be_visible()
 btn("Monthly Totals").click()
 expect(page.get_by_text(re.compile(r".*00:42:00 · 1 timed workout"))).to_be_visible()
 expect(page.get_by_text(re.compile(r".*00:25:00.*"))).to_have_count(0)
 print("PASS: duration Analysis in guest and signed-in modes with separate clocks and weekly/monthly totals")
 # Display precision only: a synthetic imported/persisted load stays byte-for-byte unchanged.
 weightsDay=(datetime.date.fromisoformat(target)-datetime.timedelta(days=2)).isoformat()
 journal="pulsepilot.training-days.v1."+owner
 page.evaluate("""([k,d])=>{
   const j=JSON.parse(localStorage.getItem(k)||'{}');
   j[d]=[{id:'fraction-fixture',exerciseName:'Fictional Precision Press',category:'Chest',reps:'5',sets:2,weightLb:250.000034,
    copiedSets:[{weightLb:250.000034,reps:5},{weightLb:158.0,weight:72.125,unit:'kg',reps:5}]}];
   localStorage.setItem(k,JSON.stringify(j));
 }""",[journal,weightsDay])
 raw_precision=read(journal)
 go("/training?date="+weightsDay)
 expect(page.get_by_text("250 lbs",exact=True)).to_be_visible()
 expect(page.get_by_text("72.13 kg",exact=True)).to_be_visible()
 expect(page.get_by_text("250.000034 lbs",exact=True)).to_have_count(0)
 assert read(journal)==raw_precision
 print("PASS: noisy planned weight and real fractional kg display with unchanged stored history")
 # Sharing is opt-in at the final action, and writes only the selected synthetic text.
 go("/training?date="+earlier)
 btn("Workout options").click();btn("Share Workout").click()
 expect(page.get_by_role("heading",name="Share Workout",exact=True)).to_be_visible()
 btn("Cancel").click()
 expect(page.get_by_role("heading",name="Training",exact=True)).to_be_visible()
 btn("Workout options").click();btn("Share Workout").click()
 page.get_by_role("checkbox",name="Fictional Native Squat",exact=True).click()
 page.get_by_role("checkbox",name="Running (Outdoor)",exact=True).click()
 expect(page.get_by_role("checkbox",name=exercise+" set 1",exact=True)).to_be_checked()
 btn("Options").click()
 page.get_by_role("checkbox",name="Total Sets",exact=True).click()
 page.get_by_role("checkbox",name="Total Workout Volume",exact=True).click()
 btn("Done").click()
 with page.expect_download() as item:
  btn("Share").click()
 payload=Path(item.value.path()).read_text()
 assert exercise in payload and "Total sets: 1" in payload and "97 lb × 8 reps" in payload and "Total workout volume: 776 lb" in payload,payload
 assert "Fictional Native Squat" not in payload and "Running (Outdoor)" not in payload and "Original note survives" not in payload,payload
 go("/guest?day="+earlier);btn("Workout options").click();btn("Share Workout").click()
 expect(page.get_by_role("heading",name="Share Workout",exact=True)).to_be_visible()
 expect(page.get_by_role("checkbox",name="Barbell Bench Press",exact=True)).to_be_visible();btn("Cancel").click()
 print("PASS: share picker cancel, checked-set selection, optional totals, guest wiring and exact fictional download")
 # Only the explicit Exercise Notes default persists; graph viewing selections do not.
 def exercise_graph(path,name):
  go(path)
  page.get_by_role("button",name=name,exact=True).click()
  btn("Graph").click()
 def configure_graph(label):
  btn("Exercise Notes").click()
  expect(page.get_by_role("heading",name="Exercise Notes",exact=True)).to_be_visible()
  btn("Default Graph").click();btn(label).click();btn("Done").click()
 signed_path="/training?date="+date
 exercise_graph(signed_path,exercise)
 configure_graph("Max Reps")
 expect(btn("Graph metric: Max Reps")).to_be_visible()
 btn("Graph metric: Max Reps").click();btn("Max Weight").click()
 expect(btn("Graph metric: Max Weight")).to_be_visible()
 exercise_graph(signed_path,exercise)
 expect(btn("Graph metric: Max Reps")).to_be_visible()
 exercise_graph(signed_path,"Running (Outdoor)")
 expect(btn("Graph metric: Max Reps")).to_have_count(0)
 guest_path="/guest?day="+date
 page.evaluate("""(day)=>{const k='pulsepilot.guest-workouts.v1';const r=JSON.parse(localStorage.getItem(k));r.push({id:'guest-canonical-graph',exerciseId:'flat-barbell-bench-press',date:day,weight:95,unit:'lb',reps:8,completed:true});localStorage.setItem(k,JSON.stringify(r));}""",date)
 exercise_graph(guest_path,exercise)
 expect(btn("Graph metric: Estimated 1RM")).to_be_visible()
 configure_graph("Max Weight")
 exercise_graph(guest_path,exercise)
 expect(btn("Graph metric: Max Weight")).to_be_visible()
 exercise_graph(signed_path,exercise)
 expect(btn("Graph metric: Max Reps")).to_be_visible()
 print("PASS: explicit Default Graph persistence, temporary selection, unrelated exercise and guest/account separation")
 # Same browser storage, different signed-in owner. Give B the same catalog
 # exercise and prove A's preference isn't adopted.
 page.evaluate("""([owner,day,label])=>{
  for(const k of Object.keys(localStorage))if(/^sb-.*-auth-token$/.test(k))localStorage.removeItem(k);
  localStorage.setItem('pulsepilot.training-days.v1.'+owner,JSON.stringify({[day]:[{id:'b-plan',exerciseName:label,category:'Chest',sets:1,reps:'8',weightLb:85,exerciseId:'flat-barbell-bench-press'}]}));
  localStorage.setItem('pulsepilot.manual-sets.v1.'+owner,JSON.stringify({[day+'::'+label]:[{id:'b-set',weightLb:85,reps:8,completed:true}]}));
 }""",[ids["b"],date,exercise])
 go("/sign-in")
 page.get_by_placeholder("you@example.com").fill("b@example.invalid")
 page.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
 page.get_by_text("Sign in to PulsePilot",exact=True).click()
 btn("Account menu").wait_for()
 exercise_graph(signed_path,exercise)
 expect(btn("Graph metric: Estimated 1RM")).to_be_visible()
 print("PASS: second authenticated owner on the same browser does not inherit default graph")
 # Same signed-in owner with a legacy ID containing a colon. History and
 # temporary Graph remain usable, but don't expose a preference for that ID.
 page.evaluate("""([owner,day,label])=>{
   const k='pulsepilot.training-days.v1.'+owner;const j=JSON.parse(localStorage.getItem(k));
   j[day][0].exerciseId='legacy:unvalidated';localStorage.setItem(k,JSON.stringify(j));
 }""",[ids["b"],date,exercise])
 exercise_graph(signed_path,exercise)
 expect(btn("Graph metric: Estimated 1RM")).to_be_visible()
 expect(btn("Exercise Notes")).to_have_count(0)
 btn("History").click()
 expect(btn("History")).to_have_attribute("aria-selected","true")
 print("PASS: legacy malformed ID keeps History/Graph and disables only persistent configuration")
 # Dated next-exercise prompts only after the final planned checkbox commits.
 prompt_first="Flat Barbell Bench Press"
 prompt_next="Floor Press"
 page.evaluate("""([owner,day,first,next])=>{
   const plans=[{weightLb:40,reps:8},{weightLb:45,reps:8}];
   const make=(exerciseName,exerciseId)=>({id:exerciseId,exerciseId,exerciseName,category:'Chest',sets:2,reps:'8',weightLb:40,routineSets:plans});
   localStorage.setItem('pulsepilot.training-days.v1.'+owner,JSON.stringify({[day]:[make(first,'flat-barbell-bench-press'),make(next,'floor-press')]}));
   localStorage.setItem('pulsepilot.manual-sets.v1.'+owner,'{}');
   localStorage.setItem('pulsepilot.guest-training-layout.v1',JSON.stringify({days:{[day]:['flat-barbell-bench-press','floor-press']},routinePlans:{[day]:{'flat-barbell-bench-press':plans,'floor-press':plans}},routines:[]}));
   localStorage.setItem('pulsepilot.guest-workouts.v1','[]');
 }""",[ids["b"],date,prompt_first,prompt_next])
 for path,stay in (("/training?date="+date,True),("/guest?day="+date,False)):
  go(path);btn(prompt_first).click()
  heading=page.get_by_role("heading",name="Next exercise",exact=True)
  expect(heading).to_have_count(0)
  check(1).click();expect(check(1)).to_be_checked();expect(heading).to_have_count(0)
  check(2).click();expect(heading).to_be_visible()
  expect(btn("Open "+prompt_next)).to_be_visible()
  if stay:
   btn("Stay here").click();expect(heading).to_have_count(0);expect(check(2)).to_be_checked()
   go(path);btn(prompt_first).click();expect(heading).to_have_count(0)
  else:
   before=page.evaluate("()=>localStorage.getItem('pulsepilot.guest-workouts.v1')")
   btn("Open "+prompt_next).click();expect(heading).to_have_count(0);expect(check(1)).not_to_be_checked()
   assert page.evaluate("()=>localStorage.getItem('pulsepilot.guest-workouts.v1')")==before
   check(1).click();check(2).click();expect(check(2)).to_be_checked();expect(heading).to_have_count(0)
 page.evaluate("""([owner,today,old])=>{
   const k='pulsepilot.training-days.v1.'+owner;const j=JSON.parse(localStorage.getItem(k));j[old]=j[today];localStorage.setItem(k,JSON.stringify(j));
 }""",[ids["b"],date,target])
 go("/training?date="+target);btn(prompt_first).click()
 check(1).click();expect(check(1)).to_be_checked()
 check(2).click();expect(check(2)).to_be_checked()
 expect(page.get_by_role("heading",name="Next exercise",exact=True)).to_have_count(0)
 print("PASS: next planned exercise prompt after durable final set, dismiss/reload, explicit no-write navigation and last exercise no prompt")
 # Both roles: reorder in a named template, not in tracked workout data.
 routine_day=(datetime.date.fromisoformat(date)-datetime.timedelta(days=48)).isoformat()
 routine_names=["Flat Barbell Bench Press","Floor Press","Incline Barbell Bench Press"]
 routine_ids=["flat-barbell-bench-press","floor-press","incline-barbell-bench-press"]
 routine_presets=[{"id":e,"name":n,"category":"Chest","sets":[{"weightLb":45+i*10,"reps":8+i}]} for i,(e,n) in enumerate(zip(routine_ids,routine_names))]
 routine_book=[{"id":"routine-reorder","name":"Fixture Ordering","days":[{"id":"focus","name":"Fixture Push","exercises":routine_presets},{"id":"control","name":"Fixture Other","exercises":routine_presets[:1]}]}]
 routine_signed="pulsepilot.training-routines.v1.account:"+ids["b"]
 routine_guest="pulsepilot.training-routines.v1.guest"
 page.evaluate("([a,b,v])=>{localStorage.setItem(a,JSON.stringify(v));localStorage.setItem(b,JSON.stringify(v));}",[routine_signed,routine_guest,routine_book])
 def edit_fixture_routine(path):
  go(path);btn("Add Exercise").click();btn("Choose exercise list or routine").click();btn("Routine: Fixture Ordering").click();btn("Edit Routine").click()
 def routine_lines():
  return page.locator("[aria-label^='Drag to reorder ']:visible").evaluate_all("(rows)=>rows.map(r=>r.getAttribute('aria-label'))")[:3]
 def expected_order(names):
  assert routine_lines()==["Drag to reorder "+n for n in names],routine_lines()
 def drag_routine(first,last,touch):
  f=page.get_by_label("Drag to reorder "+first,exact=True).first
  t=page.get_by_label("Drag to reorder "+last,exact=True).first
  f.scroll_into_view_if_needed();t.scroll_into_view_if_needed()
  start=f.bounding_box();end=t.bounding_box()
  x=start["x"]+start["width"]/2;y=start["y"]+start["height"]/2
  yy=end["y"]+end["height"]/2
  if touch:
   cdp=context.new_cdp_session(page)
   cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y}]})
   for i in range(1,7):
    cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x,"y":y+(yy-y)*i/6}]})
   cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]})
   cdp.detach()
  else:
   page.mouse.move(x,y);page.mouse.down();page.mouse.move(x,yy,steps=7);page.mouse.up()
 for route,key,other,touch in (("/training?date="+routine_day,routine_signed,routine_guest,False),("/guest?day="+routine_day,routine_guest,routine_signed,True)):
  edit_fixture_routine(route)
  expected_order(routine_names)
  expect(btn("Move "+routine_names[0]+" up").first).to_be_disabled()
  expect(btn("Move "+routine_names[2]+" down").first).to_be_disabled()
  drag_routine(routine_names[0],routine_names[1],touch)
  expected_order([routine_names[1],routine_names[0],routine_names[2]])
  btn("Move "+routine_names[1]+" down").first.click();expected_order(routine_names)
  btn("Move "+routine_names[1]+" up").first.click()
  other_bytes=page.evaluate("k=>localStorage.getItem(k)",other)
  old_bytes=page.evaluate("k=>localStorage.getItem(k)",key)
  assert json.loads(old_bytes)==routine_book
  btn("Save Routine").click()
  expect(btn("Log Fixture Push as planned")).to_be_visible()
  moved_data=page.evaluate("k=>JSON.parse(localStorage.getItem(k))",key)
  assert moved_data[0]["days"][0]["exercises"]==[routine_presets[1],routine_presets[0],routine_presets[2]]
  assert moved_data[0]["days"][1]==routine_book[0]["days"][1]
  assert page.evaluate("k=>localStorage.getItem(k)",other)==other_bytes
  edit_fixture_routine(route)
  expected_order([routine_names[1],routine_names[0],routine_names[2]])
  btn("Move "+routine_names[1]+" down").first.click();btn("Back from Edit Routine").click()
  expect(btn("Log Fixture Push as planned")).to_be_visible()
  assert page.evaluate("k=>JSON.parse(localStorage.getItem(k))",key)==moved_data
  btn("Back from Fixture Ordering").click();expect(btn("Choose exercise list or routine")).to_be_visible()
  btn("Choose exercise list or routine").click();btn("Routine: Fixture Ordering").click()
  btn("Log Fixture Push as planned").click();expect(btn("Back from Log All")).to_be_visible();btn("Save").click()
  expect(btn(routine_names[1])).to_be_visible()
  assert btn(routine_names[1]).bounding_box()["y"]<btn(routine_names[0]).bounding_box()["y"]
 print("PASS: pointer and touch routine reordering, accessible controls, save/reload/back, scoped templates and Log Day order")

 # Log All is a dated, no-write-until-save review and does not edit the saved routine.
 review_date=(datetime.date.fromisoformat(date)-datetime.timedelta(days=49)).isoformat()
 review_values=[{**routine_presets[0],"sets":[{"weightLb":45,"reps":8},{"weightLb":55,"reps":9}]},routine_presets[1],{**routine_presets[2],"sets":[]}]
 review_book=[{"id":"routine-reorder","name":"Fixture Ordering","days":[{"id":"focus","name":"Fixture Push","exercises":review_values}]}]
 page.evaluate("([a,b,v])=>{localStorage.setItem(a,JSON.stringify(v));localStorage.setItem(b,JSON.stringify(v));}",[routine_signed,routine_guest,review_book])
 for route,book,ledger,sets_key,signed in (("/training?date="+review_date,routine_signed,"pulsepilot.training-days.v1."+ids["b"],"pulsepilot.manual-sets.v1."+ids["b"],True),("/guest?day="+review_date,routine_guest,"pulsepilot.guest-training-layout.v1","pulsepilot.guest-workouts.v1",False)):
  def current_work():
   return page.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",[book,ledger,sets_key])
  def launch_review():
   btn("Add Exercise").click()
   if not btn("Log Fixture Push as planned").is_visible():
    btn("Choose exercise list or routine").click();btn("Routine: Fixture Ordering").click()
   btn("Log Fixture Push as planned").click()
   expect(btn("Back from Log All")).to_be_visible()
  def include(name):
   return page.get_by_role("checkbox",name="Include "+name,exact=True)
  go(route);launch_review();before=current_work()
  for name in routine_names:include(name).click()
  expect(btn("Save")).to_be_disabled()
  btn("Back from Log All").click();expect(btn("Log Fixture Push as planned")).to_be_visible()
  assert current_work()==before
  btn("Log Fixture Push as planned").click()
  include(routine_names[0]+" set 2").click();include(routine_names[1]).click()
  btn("Edit").click()
  reps=page.get_by_role("textbox",name=routine_names[0]+" set 1 reps",exact=True)
  reps.fill("0");btn("Save").click();expect(page.get_by_text("positive whole reps",exact=False)).to_be_visible()
  assert current_work()==before
  reps.fill("12")
  btn("Save").click()
  expect(btn(routine_names[0])).to_be_visible();expect(btn(routine_names[2])).to_be_visible();expect(btn(routine_names[1])).to_have_count(0)
  after=current_work()
  assert after[0]==before[0] and after[2]==before[2]
  data=json.loads(after[1])
  if signed:
   planned=data[review_date]
   assert [e["exerciseId"] for e in planned]==[routine_ids[0],routine_ids[2]]
   assert [e["routineSets"] for e in planned]==[[{"weightLb":45,"reps":12}],[{}]]
  else:
   assert data["days"][review_date]==[routine_ids[0],routine_ids[2]]
   assert data["routinePlans"][review_date]=={routine_ids[0]:[{"weightLb":45,"reps":12}],routine_ids[2]:[{}]}
  launch_review();btn("Save").click()
  expect(page.get_by_text("Couldn’t save this routine.",exact=False)).to_be_visible()
  assert current_work()==after
 print("PASS: guest and signed-in Log All review, selection/validation, same-date save, blank plan, cancel and no duplicate")

 # Root routine picker follows the documented in-session selection flow without moving the workout date.
 pick_date=(datetime.date.fromisoformat(date)-datetime.timedelta(days=50)).isoformat()
 second={**review_book[0],"id":"other-routine","name":"Other Pattern"}
 page.evaluate("([a,b,v])=>{localStorage.setItem(a,JSON.stringify(v));localStorage.setItem(b,JSON.stringify(v));}",[routine_signed,routine_guest,[*review_book,second]])
 for path in ("/training?date="+pick_date,"/guest?day="+pick_date):
  go(path)
  btn("Add Exercise").click();btn("Choose exercise list or routine").click();btn("Routine: Fixture Ordering").click()
  expect(btn("Log Fixture Push as planned")).to_be_visible()
  btn("Choose exercise list or routine").click();btn("Routine: Other Pattern").click()
  expect(btn("Back from Other Pattern")).to_be_visible()
  btn("Choose exercise list or routine").click();btn("Create New Routine").click()
  btn("Back from New Routine").click();expect(btn("Back from Other Pattern")).to_be_visible()
  btn("Back from Other Pattern").click();expect(btn("Choose exercise list or routine")).to_be_visible()
  # Explicit All Exercises is a choice, not an incidental effect of Back.
  btn("Choose exercise list or routine").click();btn("Routine: Other Pattern").click()
  btn("Choose exercise list or routine").click();btn("All Exercises").click()
  expect(btn("Choose exercise list or routine")).to_be_visible()
  btn("Choose exercise list or routine").click();btn("Create New Routine").click()
  page.get_by_role("textbox",name="Routine name",exact=True).fill("Created Pattern");btn("Save Routine").click()
  expect(btn("Back from Created Pattern")).to_be_visible();btn("Back from Created Pattern").click()
  # Both picker variants expose a Back control to the dated workout.
  (btn("Back from exercise library") if path.startswith("/training") else btn("Back to workout log")).click()
  btn("Add Exercise").click();expect(btn("Back from Created Pattern")).to_be_visible()
  expected_day=datetime.date.fromisoformat(pick_date)
  month=expected_day.strftime("%B" if path.startswith("/training") else "%b")
  expect(page.get_by_text("Choose one routine day for",exact=False)).to_contain_text(re.compile(rf"{month} {expected_day.day}\b",re.I))
 print("PASS: routine chooser switching, All Exercises, bounded Back, newly created routine auto-selection and day continuity")
 # Signed routine commits must see fresh owner-keyed imported CSV history.
 occupied=(datetime.date.fromisoformat(date)-datetime.timedelta(days=51)).isoformat()
 b_journal="pulsepilot.training-days.v1."+ids["b"]
 b_csv="pulsepilot.account.v1."+ids["b"]+".pulsepilot.strength-csv.v1"
 a_journal="pulsepilot.training-days.v1."+ids["a"]
 a_csv="pulsepilot.account.v1."+ids["a"]+".pulsepilot.strength-csv.v1"
 a_book="pulsepilot.training-routines.v1.account:"+ids["a"]
 page.evaluate("([k,v])=>localStorage.setItem(k,JSON.stringify(v))",[a_book,review_book])
 go("/training?date="+occupied);launch_review()
 imported_csv=[{"id":"old-b-csv","exerciseId":routine_ids[1],"date":occupied,"weight":72.5,"unit":"kg","reps":7,"completed":False}]
 page.evaluate("([k,v])=>navigator.locks.request(k,()=>localStorage.setItem(k,JSON.stringify(v)))",[b_csv,imported_csv])
 read_guard=lambda:page.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",[b_journal,b_csv,a_journal,a_csv])
 prior_guard=read_guard()
 btn("Save").click();expect(page.get_by_text("Couldn’t save this routine.",exact=False)).to_be_visible()
 assert read_guard()==prior_guard
 btn("Back from Log All").click()
 # The second signed-in owner may plan on the exact same day: B's history is not A's.
 page.evaluate("()=>{for(const k of Object.keys(localStorage))if(/^sb-.*-auth-token$/.test(k))localStorage.removeItem(k);}")
 go("/sign-in")
 page.get_by_placeholder("you@example.com").fill("a@example.invalid")
 page.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
 page.get_by_text("Sign in to PulsePilot",exact=True).click()
 btn("Account menu").wait_for()
 go("/training?date="+occupied);launch_review();btn("Save").click()
 expect(btn(routine_names[0])).to_be_visible()
 verified_guard=read_guard()
 assert verified_guard[:2]==prior_guard[:2] and verified_guard[3]==prior_guard[3]
 assert occupied in json.loads(verified_guard[2])
 print("PASS: fresh signed owner CSV history protects its occupied date without affecting the other owner")
