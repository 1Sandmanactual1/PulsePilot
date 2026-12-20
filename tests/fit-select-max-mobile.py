"""Read-only FitNotes Select Max QA using the rendered web app and local fictional owners."""
from pathlib import Path
fixture=Path(__file__).with_name("fitnotes-flow-mobile.py").read_text()
exec(compile(fixture.split("\nsrv=ThreadingHTTPServer",1)[0],"local-select-max-fixture","exec"))
srv=ThreadingHTTPServer(("127.0.0.1",19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
day=(today-datetime.timedelta(days=5)).isoformat()
before=(today-datetime.timedelta(days=7)).isoformat()
after=(today-datetime.timedelta(days=3)).isoformat()
timed_day=(today-datetime.timedelta(days=8)).isoformat()
collision=(today-datetime.timedelta(days=9)).isoformat()
duplicate=(today-datetime.timedelta(days=10)).isoformat()
bench="Flat Barbell Bench Press"
run="Running (Outdoor)"
eid="flat-barbell-bench-press"
def signed_exercise(id,stable=eid,name=bench,category="Chest",**extra):
    return dict(id=id,exerciseId=stable,exerciseName=name,category=category,sets=0,reps="0",weightLb=0,**extra)
def signed_set(id,weight,reps,completed=True):
    return dict(id=id,weightLb=weight,reps=reps,completed=completed)
def guest_set(id,d,weight,reps,unit="lb",stable=eid,completed=True):
    return dict(id=id,exerciseId=stable,date=d,weight=weight,reps=reps,unit=unit,completed=completed)
gkey="pulsepilot.guest-workouts.v1"
layout="pulsepilot.guest-training-layout.v1"
a_book="pulsepilot.training-days.v1."+ids["a"]
b_book="pulsepilot.training-days.v1."+ids["b"]
a_log="pulsepilot.manual-sets.v1."+ids["a"]
b_log="pulsepilot.manual-sets.v1."+ids["b"]
csv="pulsepilot.account.v1."+ids["a"]+".pulsepilot.strength-csv.v1"
seed={gkey:[guest_set("g-valid",before,100,5),guest_set("g-kg",before,72.5,3,"kg"),
            guest_set("g-workout",day,110,5),guest_set("g-incomplete",day,800,1,completed=False),
            guest_set("g-future-to-workout",after,999,5),guest_set("g-namesake",before,777,2,stable="barbell-bench-press"),
            guest_set("fitnotes:fixture:0",before,666,2),guest_set("g-timed",day,888,2,stable="running-outdoor")],
      layout:{"days":{day:[eid,"running-outdoor","incline-barbell-bench-press"]},"supersets":{},"routines":[]},
      a_book:{day:[signed_exercise("a-day"),signed_exercise("run","running-outdoor",run,"Cardio",timedMode="distance-time")],
              before:[signed_exercise("a-before")],after:[signed_exercise("a-after")],
              timed_day:[signed_exercise("a-timed",timedMode="time-only")],
              collision:[signed_exercise("a-collide","barbell-bench-press")]},
      a_log:{day+"::"+bench:[signed_set("a-best",125,5),signed_set("a-incomplete",800,1,False)],
             before+"::"+bench:[signed_set("a-first",110,5),signed_set("a-rm",150,1)],
             after+"::"+bench:[signed_set("a-future-to-workout",999,5)],
             timed_day+"::"+bench:[signed_set("a-timed-row",888,2)],
             collision+"::"+bench:[signed_set("a-namesake",777,2)],
             duplicate+"::"+bench:[signed_set("a-no-identity",555,2)]},
      b_book:{day:[signed_exercise("b-current")]},
      b_log:{day+"::"+bench:[signed_set("b-best",65,4)]},
      csv:[guest_set("fitnotes:fixture:1",before,666,2,"kg")]}
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),headless=True,args=["--no-sandbox"])
    for width in (320,393):
        c=browser.new_context(viewport={"width":width,"height":844},is_mobile=True,has_touch=True,device_scale_factor=2,timezone_id="America/Chicago")
        c.set_default_timeout(5000)
        external=[]
        def restrict(route):
            if not route.request.url.startswith((base+"/","data:","blob:")):
                external.append(route.request.url.split("/",3)[2]);return route.abort()
            return route.continue_()
        c.route("**/*",restrict)
        c.add_init_script("for(const [k,v] of Object.entries("+json.dumps(seed)+")) if(!localStorage.getItem(k)) localStorage.setItem(k,JSON.stringify(v));")
        p=c.new_page()
        def go(path):p.goto(base+path,wait_until="domcontentloaded")
        def btn(name):return p.get_by_role("button",name=name,exact=True)
        def words(name):return p.get_by_text(name,exact=True)
        def field(name):return p.get_by_label(name,exact=True)
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def snapshot():return p.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",list(seed))
        def signin(k):
            go("/sign-in")
            p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click()
            btn("Account menu").wait_for()
        def track(path):
            go(path);btn(bench).click()
        def calculator(expected):
            stable=snapshot()
            btn("Set Calculator").click();btn("Select Max").click()
            targets=p.get_by_role("button",name=re.compile(r"^\d+RM: "))
            expect(targets).to_have_count(len(expected))
            for target in expected:expect(btn(target)).to_be_visible()
            check_width()
            btn("Cancel Select Max").click()
            expect(field("Base weight (lb)")).to_have_count(0)
            p.get_by_role("dialog").get_by_role("button",name="lb",exact=True).click();field("Base weight (lb)").fill("55");btn("50%").click()
            btn("Select Max").click();btn("Back to Set Calculator").click()
            expect(field("Base weight (lb)")).to_have_value("55")
            btn("Select Max").click();btn(expected[-1]).click()
            weight,unit=expected[-1].split(": ")[1].split(" · ")[0].split(" ")
            expect(field("Base weight ("+unit+")")).to_have_value(weight)
            expect(words("Calculated weight: "+str(float(weight)*.5).rstrip("0").rstrip(".")+" "+unit)).to_be_visible()
            if "kg" in expected[0]:
                btn("Select Max").click();btn(expected[0]).click()
                expect(field("Base weight (kg)")).to_have_value("72.5")
                expect(words("Calculated weight: 36.25 kg")).to_be_visible()
            btn("Close Set Calculator").click()
            btn("1RM Calculator").click();p.get_by_role("dialog").get_by_role("button",name="lb",exact=True).click();field("Set weight (lb)").fill("100");field("Reps in set").fill("5")
            expect(words("Estimated 1RM: 112.5 lb")).to_be_visible()
            btn("Close 1RM calculator").click()
            assert snapshot()==stable
            check_width()
        track("/guest?day="+day)
        calculator(["3RM: 72.5 kg · "+before,"5RM: 110 lb · "+day])
        go("/guest?day="+day);btn("Incline Barbell Bench Press").click()
        btn("Set Calculator").click();btn("Select Max").click()
        expect(words("No completed rep maxes available. Enter a base weight manually.")).to_be_visible()
        btn("Cancel Select Max").click();expect(field("Base weight (lb)")).to_have_count(0)
        btn("Close Set Calculator").click()
        go("/guest?day="+day);btn(run).click()
        expect(btn("Set Calculator")).to_have_count(0)
        signin("a");track("/training?date="+day)
        calculator(["1RM: 150 lb · "+before,"5RM: 125 lb · "+day])
        go("/training?date="+day);btn(run).click()
        expect(btn("Set Calculator")).to_have_count(0)
        go("/today");btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");track("/training?date="+day)
        calculator(["4RM: 65 lb · "+day])
        assert not external,external
        print(f"PASS {width}px: exact completed strength, selected date, lb/kg, collisions/import exclusion, cancel/back, arithmetic, no writes, owner isolation",flush=True)
        c.close()
    browser.close()
