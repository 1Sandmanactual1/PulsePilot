"""Actual rep-max graph source dates in the rendered guest and local A/B Training routes."""
from pathlib import Path
fixture=Path(__file__).with_name("fit-select-max-mobile.py").read_text()
exec(compile(fixture.split("\nwith sync_playwright()",1)[0],"local-record-graph-fixture","exec"))
first=(today-datetime.timedelta(days=12)).isoformat()
tie=(today-datetime.timedelta(days=6)).isoformat()
for d,v in [(first,105),(tie,105),(day,95)]:
    seed[gkey]+=[guest_set("g-pr-"+d,d,v,5)]
    if d==day: seed[gkey]=[x for x in seed[gkey] if x["id"]!="g-workout"]
for d,v in [(first,120),(tie,120),(day,98)]:
    if d!=day:seed[a_book][d]=[signed_exercise("a-pr-"+d)]
    rows=seed[a_log].setdefault(d+"::"+bench,[])
    if d==day:rows[:]=[x for x in rows if x["id"]!="a-best"]
    rows.append(signed_set("a-pr-"+d,v,5))
# A new increase after the initial PR, before an equal and a lower workout.
middle=(today-datetime.timedelta(days=7)).isoformat()
seed[gkey]+=[guest_set("g-real-improvement",middle,110,5),guest_set("g-actual-kg",middle,73,5,"kg"),guest_set("fitnotes:illegitimate:5",day,860,5)]
seed[a_log][middle+"::"+bench]+=[signed_set("a-real-improvement",125,5)]
seed[gkey]+=[guest_set("g-equal",tie,110,5)]
seed[a_log][tie+"::"+bench]+=[signed_set("a-equal",125,5)]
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
        def btn(n):return p.get_by_role("button",name=n,exact=True)
        def field(n):return p.get_by_label(n,exact=True)
        def words(n):return p.get_by_text(n,exact=True)
        def go(path):p.goto(base+path,wait_until="domcontentloaded")
        def saved():return p.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",list(seed))
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def graph(path):
            go(path);btn(bench).click();p.get_by_role("tab",name="Graph",exact=True).click()
            p.get_by_role("button",name=re.compile("^Graph metric:")).click()
            btn(re.compile(r"^(?:Rep Maxes|Personal Records)$")).click()
        def reps(old,new):
            btn(old).click();field("Rep count").fill(str(new));btn("Apply reps").click()
        def source(weight,unit):
            expect(btn("View source workout")).to_have_text(re.compile(r" · "+str(weight)+r" "+unit+r"$"))
            return btn("View source workout").inner_text().split(" · ")[0]
        def date_label(value):return p.evaluate("d=>new Intl.DateTimeFormat(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}).format(Date.parse(d+'T12:00:00Z'))",value)
        def exercise(path,initial,latest,kg):
            graph(path);stable=saved();reps("1 rep",5)
            btn("Graph options").click();btn("Custom Date").click()
            field("Start date").fill(tie);field("End date").fill(day);btn("Apply dates").click()
            expect(btn("View source workout")).to_have_count(0)
            btn("All dates").click()
            expect(btn("Newer point")).to_be_disabled()
            actual=source(latest,"lb")
            assert actual==date_label(middle),(actual,middle)
            btn("Older point").click()
            assert source(initial,"lb")==date_label(first)
            expect(btn("Older point")).to_be_disabled()
            btn("Newer point").click()
            btn("View source workout").click()
            expect(p.get_by_role("heading",name=actual,exact=True)).to_be_visible()
            btn("Back").click();expect(btn("5 reps")).to_be_visible()
            assert source(latest,"lb")==actual
            btn("Graph options").click();btn("Custom Date").click()
            field("Start date").fill(tie);field("End date").fill(after);btn("Apply dates").click()
            expect(words("Enter valid dates in order, through the workout date.")).to_be_visible()
            btn("Cancel").click()
            btn("All dates").click();assert source(latest,"lb")==actual
            btn("kg").click()
            if kg is None:expect(btn("View source workout")).to_have_count(0)
            else:assert source(kg,"kg")==actual
            assert saved()==stable and p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        exercise("/guest?day="+day,105,110,73)
        signin("a");exercise("/training?date="+day,120,125,None)
        go("/today");btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");graph("/training?date="+day);stable=saved()
        reps("1 rep",5);expect(btn("View source workout")).to_have_count(0)
        reps("5 reps",4);assert source(65,"lb")==date_label(day)
        assert saved()==stable and not external,external
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        print(f"PASS {width}px: true rep-max dates, equal/lower excluded, range checks earlier PRs, live route Back, separate units, guest and isolated owners",flush=True)
        c.close()
    browser.close()
