"""320/393px Progress report regression; export with fictional loopback credentials first."""
from pathlib import Path
fixture=Path(__file__).with_name("nutrition-report-mobile.py").read_text()
exec(compile(fixture.split("srv=ThreadingHTTPServer",1)[0], "progress-range-fixture", "exec"))
srv=ThreadingHTTPServer(("127.0.0.1",19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
def d(offset):return (today+datetime.timedelta(days=offset)).isoformat()
def guest(name,offset,calories):return dict(id=name,name=name,date=d(offset),meal="lunch",
    calories=calories,protein=0,carbohydrates=0,fat=0)
def owner(r):
    return dict(id=r["id"],name=r["name"],recordedOn=r["date"],meal="lunch",
      calories=r["calories"],proteinGrams=r["protein"],carbsGrams=r["carbohydrates"],fatGrams=r["fat"])
guest_key="pulsepilot.guest-food-diary.v1"
a_key="pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
b_key="pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
g=[guest("Guest today",0,10),guest("Guest measured zero",-6,0),guest("Guest month edge",-29,30),
   guest("Guest quarter edge",-89,15),guest("Outside ninety",-90,500),guest("Future guest",1,999)]
a=[owner({**row,"id":"a"+row["id"],"name":"Owner A "+row["name"]}) for row in g]
# Preserve a real logged row with an unavailable specific nutrient.
a.append({"id":"partial","name":"Unavailable calories","recordedOn":d(-9),"meal":"lunch",
          "proteinGrams":3,"carbsGrams":1,"fatGrams":0})
b=[owner(guest("Owner B only",-29,777))]
seed={guest_key:{"entries":g,"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))},a_key:a,b_key:b}

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM","/tmp/chromium"),headless=True,args=["--no-sandbox"])
    for width in (320,393):
        c=browser.new_context(viewport={"width":width,"height":844},is_mobile=True,has_touch=True,timezone_id="America/Chicago")
        attempted=[]
        def scoped(r):
            if r.request.url.startswith((base+"/","data:","blob:")):return r.continue_()
            attempted.append(r.request.url.split("/",3)[2]);r.abort()
        c.route("**/*",scoped)
        c.add_init_script("for (const [k,v] of Object.entries("+json.dumps(seed)+")) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v));")
        pg=c.new_page()
        def go(path):pg.goto(base+path,wait_until="domcontentloaded")
        def btn(name):return pg.get_by_role("button",name=name,exact=True)
        def words(text):return pg.get_by_text(text,exact=True)
        def width_ok():assert pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def signin(who):
            go("/sign-in")
            pg.get_by_placeholder("you@example.com").fill(who+"@example.invalid")
            pg.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click()
            btn("Account menu").wait_for()
        def report(prefix, missing=False):
            date=pg.get_by_label("Period ending",exact=True)
            expect(btn("Next period")).to_be_disabled()
            for length,total in (("Day",10),("7 days",10),("30 days",40),("90 days",55)):
                btn(length).click()
                expect(btn(length)).to_have_attribute("aria-pressed","true")
                expect(words("Logged total: "+str(total)+" kcal")).to_be_visible()
                expect(date).to_have_value(d(0))
                width_ok()
            expect(pg.get_by_text("Recorded amounts for Calories: 4 of 90 days.",exact=True)).to_be_visible()
            expect(words("Chart shows recorded totals in groups of up to 7 days.")).to_be_visible()
            expect(btn(prefix+"Guest quarter edge, 15 kcal")).to_be_visible()
            expect(pg.get_by_text(re.compile("Future guest"))).to_have_count(0)
            if missing:
                expect(words("1 entry is missing this amount. The recorded total may be incomplete.")).to_be_visible()
            else:
                expect(words("1 entry is missing this amount. The recorded total may be incomplete.")).to_have_count(0)
            btn("Previous period").click()
            expect(date).to_have_value(d(-90))
            expect(words("Logged total: 500 kcal")).to_be_visible()
            btn("Next period").click()
            expect(date).to_have_value(d(0))
            btn("30 days").click()
            expect(btn(prefix+"Guest quarter edge, 15 kcal")).to_have_count(0)
            btn("7 days").click()
            expect(words("0 kcal")).to_be_visible()
            expect(words("Not logged").first).to_be_visible()
            date.fill("1900-01-01")
            expect(btn("Previous period")).to_be_disabled()
            btn("90 days").click()
            expect(btn("Previous period")).to_be_disabled()
            expect(words("No calories amounts logged in this period")).to_be_visible()
            btn("Return to today").click()
            expect(date).to_have_value(d(0))
        go("/progress")
        report("")
        expect(pg.get_by_text(re.compile("Owner A|Owner B only"))).to_have_count(0)
        signin("a");go("/insights")
        report("Owner A ", True)
        expect(pg.get_by_text("Owner B only",exact=True)).to_have_count(0)
        btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(pg.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");go("/insights")
        btn("30 days").click()
        expect(words("Logged total: 777 kcal")).to_be_visible()
        expect(btn("Owner B only, 777 kcal")).to_be_visible()
        expect(pg.get_by_text(re.compile("Owner A|Guest quarter edge"))).to_have_count(0)
        assert all(pg.evaluate("k=>JSON.parse(localStorage.getItem(k))",k)==v for k,v in seed.items())
        assert not attempted,attempted
        width_ok()
        print(f"PASS {width}px guest/A/B: four ranges, coverage, unknown and zero, boundaries, previous/next, owner isolation, no writes or external traffic",flush=True)
        c.close()
    browser.close()
