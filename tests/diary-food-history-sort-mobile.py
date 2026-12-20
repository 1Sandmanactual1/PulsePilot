"""Verify dated Food History sorting in the real rendered guest and signed-in phone UI."""
from pathlib import Path
fixture=Path(__file__).with_name("nutrition-report-mobile.py").read_text()
exec(compile(fixture.split("\nsrv=ThreadingHTTPServer",1)[0],"local-food-sort-fixture","exec"))
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
target=(today-datetime.timedelta(days=3)).isoformat()
older=(today-datetime.timedelta(days=4)).isoformat()
earliest=(today-datetime.timedelta(days=5)).isoformat()
gkey="pulsepilot.guest-food-diary.v1"
ak="pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
bk="pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
def row(id,name,date,amount=None,portion_label="30 g",calories=80):
    unit=dict(calories=calories,protein=2,carbohydrates=4,fat=1)
    nutrients={k:v*(amount if amount else 1) for k,v in unit.items()}
    out=dict(id=id,name=name,date=date,meal="lunch",**nutrients)
    if amount:out["portion"]=dict(label=portion_label,amount=amount,perPortion=unit)
    return out
def account(r):
    result=dict(r)
    result["recordedOn"]=result.pop("date")
    for k,v in (("protein","proteinGrams"),("carbohydrates","carbsGrams"),("fat","fatGrams")):
        result[v]=result.pop(k)
    return result
grows=[
    row("current","Same-day fixture",target),row("future","After target not listed",today.isoformat()),
    row("meal-total:imported","Imported lunch total",older),
    row("newer-z","Zucchini fixture",older), row("apple-new","Apple fixture",older,2),
    row("apple-variant","Apple fixture",older,1,"50 g",130),
    row("apple-unmeasured-repeat","Apple fixture",older,.5,"previously logged portion"),
    row("apple-unmeasured","Apple fixture",earliest),row("pear","Pear fixture",older),
    row("apple-old-one","Apple fixture",earliest,1),
    row("apple-old-half","Apple fixture",earliest,.5),
]
seed={gkey:{"entries":grows,"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))},
      ak:[account(dict(r,name="Owner A "+r["name"])) for r in grows],
      bk:[account(row("b-row","Owner B only",older)),account(row("b-current","Owner B same day",target))]}
srv=ThreadingHTTPServer(("127.0.0.1",19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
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
        c.add_init_script("for (const [k,v] of Object.entries("+json.dumps(seed)+")) if (!localStorage.getItem(k)) localStorage.setItem(k,JSON.stringify(v));")
        p=c.new_page()
        def go(path):p.goto(base+path,wait_until="domcontentloaded")
        def btn(name):return p.get_by_role("button",name=name,exact=True)
        def words(name):return p.get_by_text(name,exact=True)
        def snapshot():return p.evaluate("keys=>keys.map(k=>localStorage.getItem(k))",list(seed))
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def open_history():
            btn("Log food for Lunch").click()
            btn("Recent").click()
            d=p.get_by_role("dialog")
            expect(d.get_by_role("heading",name="Food history")).to_be_visible()
            return d
        def verify(pre):
            stable=snapshot()
            d=open_history()
            entries=d.get_by_role("button",name=re.compile("kcal (?:logged|per previously logged portion)"))
            rows=lambda:[x.split(" fixture")[0].removeprefix(pre) for x in entries.all_text_contents()]
            expect(entries).to_have_count(6)
            recent=["Same-day","Zucchini","Apple","Apple","Apple","Pear"]
            assert rows()==recent,rows()
            expect(btn("Most Recent")).to_have_attribute("aria-pressed","true")
            btn("Most Frequent").click()
            assert rows()==["Apple","Apple","Same-day","Zucchini","Apple","Pear"],rows()
            btn("A–Z").click();assert rows()==["Apple","Apple","Apple","Pear","Same-day","Zucchini"],rows()
            btn("Z–A").click();assert rows()==["Zucchini","Same-day","Pear","Apple","Apple","Apple"],rows()
            for excluded in ("After target not listed","Imported lunch total","Owner B only"):
                expect(d.get_by_text(re.compile(excluded))).to_have_count(0)
            d.get_by_role("button",name=re.compile("^"+pre+r"Apple fixture.*2 × 30 g")).click()
            expect(words("One portion: 30 g")).to_be_visible()
            expect(p.get_by_label("Number of portions")).to_have_value("2")
            expect(words("160 kcal · 4 g protein · 8 g carbs · 2 g fat")).to_be_visible()
            btn("Back to food results").click()
            expect(btn("Z–A")).to_have_attribute("aria-pressed","true")
            d.get_by_role("button",name=re.compile("^"+pre+r"Apple fixture.*previously logged portion")).click()
            expect(words("From your own food diary · serving size not recorded")).to_be_visible()
            expect(p.get_by_label("Number of portions")).to_have_value("0.5")
            expect(words("40 kcal · 1 g protein · 2 g carbs · 0.5 g fat")).to_be_visible()
            btn("Cancel food entry").first.click()
            expect(btn("Previous day")).to_be_enabled()
            assert snapshot()==stable
            check_width()
        go("/food-log?day="+target);verify("")
        signin("a");go("/nutrition?day="+target);verify("Owner A ")
        btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");go("/nutrition?day="+target)
        d=open_history()
        expect(d.get_by_role("button",name=re.compile("Owner B only"))).to_be_visible()
        expect(d.get_by_role("button",name=re.compile("Owner B same day"))).to_be_visible()
        expect(d.get_by_text(re.compile("Owner A|Apple fixture"))).to_have_count(0)
        btn("Cancel food entry").click()
        check_width()
        assert not external,external
        print(f"PASS {width}px: four sort modes, exact variants and known amounts, same and earlier dates, aggregate exclusion, owner isolation, no writes",flush=True)
        c.close()
    browser.close()
