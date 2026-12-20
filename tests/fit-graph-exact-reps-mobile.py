"""Exact rep graph verification in the rendered guest and fictional signed Training routes."""
from pathlib import Path
fixture=Path(__file__).with_name("fit-select-max-mobile.py").read_text()
exec(compile(fixture.split("\nwith sync_playwright()",1)[0],"local-exact-rep-fixture","exec"))
seed[gkey]+= [
    guest_set("g-same-reps-lower",day,90,5),guest_set("g-other-reps-heavier",day,205,4),
    guest_set("g-incomplete-heavier",day,900,5,completed=False),guest_set("g-real-kg",day,65,5,"kg"),
    guest_set("g-same-name-other",collision,800,5,stable="barbell-bench-press"),
    guest_set("fitnotes:fixture:2",day,700,5),guest_set("g-timed-prefix",day,600,5,stable="running-outdoor")
]
seed[a_log][day+"::"+bench]+= [signed_set("a-same-reps-lower",90,5),signed_set("a-other-reps-heavier",209,4),
                                 signed_set("a-incomplete-heavier",900,5,False)]
for d in (timed_day,collision,duplicate):
    seed[a_log][d+"::"+bench]+= [signed_set("a-excluded-"+d,700,5)]
seed[csv]+=[guest_set("fitnotes:fixture:4",collision,800,5,"kg")]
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
        def tab(name):return p.get_by_role("tab",name=name,exact=True)
        def words(name):return p.get_by_text(name,exact=True)
        def field(name):return p.get_by_label(name,exact=True)
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def snapshot():return p.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",list(seed))
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def graph(path):
            go(path);btn(bench).click()
            tab("History").click();expect(tab("History")).to_have_attribute("aria-selected","true")
            tab("Graph").click();expect(tab("Graph")).to_have_attribute("aria-selected","true")
        def metric(name):p.get_by_role("button",name=re.compile("^Graph metric:")).click();btn(name).click()
        def reps(value,previous=None):
            btn("Select reps" if previous is None else "Select reps: "+str(previous)).click()
            expect(field("Rep count")).to_have_value("" if previous is None else str(previous))
            field("Rep count").fill(str(value));btn("Apply reps").click()
        def source_weight(weight,unit):
            expect(btn("View source workout")).to_have_text(re.compile(r" · "+str(weight)+r" "+unit+r"$"))
        def exercise(path,lb_here,lb_before,kg_here,other):
            graph(path)
            stable=snapshot()
            metric("Weight and Reps")
            expect(words("Select a rep count to see recorded weights.")).to_be_visible()
            expect(btn("View source workout")).to_have_count(0)
            reps(5);source_weight(lb_here,"lb")
            expect(btn("Newer point")).to_be_disabled()
            btn("Older point").click();source_weight(lb_before,"lb")
            expect(btn("Older point")).to_be_disabled() # no namesake/import/timed points
            point=btn("View source workout").inner_text()
            btn("View source workout").click()
            expect(p.get_by_role("heading",name=point.split(" · ")[0],exact=True)).to_be_visible()
            btn("Back").click()
            expect(btn("Graph metric: Weight and Reps")).to_be_visible()
            expect(btn("Select reps: 5")).to_be_visible()
            expect(btn("View source workout")).to_have_text(point)
            btn("kg").click()
            if kg_here is not None:
                source_weight(kg_here,"kg")
                expect(btn("Older point")).to_be_disabled() # lb never converted
            else:
                expect(words("No measured values for this range. Missing data is not zero.")).to_be_visible()
            btn("lb").click();reps(4,5);source_weight(other,"lb")
            btn("Select reps: 4").click();field("Rep count").fill("5e0");btn("Apply reps").click()
            expect(words("Enter a rep count from 1 to 999.")).to_be_visible()
            btn("Cancel").click();source_weight(other,"lb")
            reps(5,4)
            btn("Graph options").click();btn("Custom Date").click()
            field("Start date").fill(before);field("End date").fill(before);btn("Apply dates").click()
            source_weight(lb_before,"lb")
            btn("All dates").click();source_weight(lb_here,"lb")
            metric("Max Weight")
            expect(btn("Graph metric: Max Weight")).to_be_visible()
            btn("Graph options").click()
            expect(p.get_by_role("checkbox",name="Trend Line")).to_be_visible()
            btn("Dismiss graph menu").click(position={"x":4,"y":7})
            tab("History").click();expect(tab("History")).to_have_attribute("aria-selected","true")
            assert snapshot()==stable
            check_width()
        exercise("/guest?day="+day,110,100,65,205)
        signin("a");exercise("/training?date="+day,125,110,None,209)
        go("/today");btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");graph("/training?date="+day)
        stable=snapshot()
        metric("Weight and Reps");reps(5)
        expect(words("No measured values for this range. Missing data is not zero.")).to_be_visible()
        reps(4,5);source_weight(65,"lb")
        assert snapshot()==stable and not external,external
        check_width()
        print(f"PASS {width}px: exact reps and highest completed set, dates/units, no mixed identities, point and Back state, existing History/Graph, owner isolation",flush=True)
        c.close()
    browser.close()
