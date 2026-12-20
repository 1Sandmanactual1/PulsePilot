"""Rendered guest and fictional signed-in no-serving totals tests."""
from pathlib import Path
fixture=Path(__file__).with_name("nutrition-report-mobile.py").read_text()
exec(compile(fixture.split("\nsrv=ThreadingHTTPServer",1)[0],"local-legacy-totals-fixture","exec"))
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
day=(today-datetime.timedelta(days=3)).isoformat()
gkey="pulsepilot.guest-food-diary.v1"
ak="pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
bk="pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
baseg=dict(id="g-food",name="Guest original food",date=day,meal="lunch",calories=100,protein=4,carbohydrates=12,fat=3)
a=dict(id="legacy-food",name="A legacy food",recordedOn=day,meal="lunch",calories=100,proteinGrams=4,carbsGrams=12,fatGrams=3)
known=dict(a,id="known-food",name="A known serving",meal="breakfast",portion=dict(label="30 g",amount=1,
  perPortion=dict(calories=100,protein=4,carbohydrates=12,fat=3)))
seed={gkey:{"entries":[baseg],"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))},
  ak:[a,known,dict(a,id="meal-total:dinner",name="Imported dinner total",meal="dinner"),
      dict(a,id="a-invalid",name="Malformed portion untouched",portion=dict(label=""))],
  bk:[dict(a,id="b-only",name="B legacy food",calories=225)]}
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
        c.add_init_script("for(const [k,v] of Object.entries("+json.dumps(seed)+")) if(!localStorage.getItem(k)) localStorage.setItem(k,JSON.stringify(v));")
        p=c.new_page()
        def go(path):p.goto(base+path,wait_until="domcontentloaded")
        def words(label):return p.get_by_text(label,exact=True)
        def btn(label):return p.get_by_role("button",name=label,exact=True)
        def field(label):return p.get_by_label(label,exact=True)
        def checks():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def read(k):return json.loads(p.evaluate("k=>localStorage.getItem(k)",k))
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def modify(k,command):
            p.evaluate("([k,command])=>navigator.locks.request(k,()=>{const list=JSON.parse(localStorage.getItem(k));const row=list.find(x=>x.id==='legacy-food');if(command==='remove')list.splice(list.indexOf(row),1);if(command==='edit')row.fatGrams=7;if(command==='aggregate')list.push({...row,id:'meal-total:lunch'});localStorage.setItem(k,JSON.stringify(list));})",[k,command])
        go("/food-log?day="+day)
        btn("Edit Guest original food").click()
        field("Calories (kcal)").fill("123")
        btn("Update food entry").click()
        expect(words("Food entry updated.")).to_be_visible()
        assert read(gkey)["entries"]==[dict(baseg,calories=123)]
        p.reload();expect(words("Guest original food")).to_be_visible();checks()
        signin("a")
        go("/nutrition?day="+day)
        btn("Edit food totals: A legacy food").click()
        expect(p.get_by_role("heading",name="Edit food totals")).to_be_visible()
        expect(btn("Previous day")).to_be_disabled()
        for field_name,value in (("calories (kcal)","100"),("protein (g)","4"),("carbohydrates (g)","12"),("fat (g)","3")):
            expect(field("Edited "+field_name)).to_have_value(value)
        expect(words("Serving size wasn’t recorded. Only the logged amounts will change.")).to_be_visible()
        for invalid in ("","-1","1.2345","1000001","Infinity"):
            field("Edited calories (kcal)").fill(invalid);expect(btn("Save food totals")).to_be_disabled()
        field("Edited calories (kcal)").fill("200")
        btn("Cancel totals edit").click()
        assert read(ak)==seed[ak]
        expect(btn("Previous day")).to_be_enabled()
        expect(btn("Edit portion: A known serving")).to_be_visible()
        expect(btn("Edit food totals: Imported dinner total")).to_have_count(0)
        expect(btn("Edit food totals: Malformed portion untouched")).to_have_count(0)
        btn("Edit food totals: A legacy food").click()
        field("Edited calories (kcal)").fill("123.125")
        field("Edited protein (g)").fill("0")
        field("Edited carbohydrates (g)").fill("2.25")
        field("Edited fat (g)").fill("1.5")
        expect(btn("Save food totals")).to_be_enabled()
        btn("Save food totals").evaluate("(el)=>{el.click();el.click()}")
        expect(words("Food totals updated.")).to_be_visible()
        final=[dict(a,calories=123.125,proteinGrams=0,carbsGrams=2.25,fatGrams=1.5),*seed[ak][1:]]
        assert read(ak)==final
        assert read(bk)==seed[bk]
        assert "portion" not in read(ak)[0]
        p.reload()
        expect(words("lunch · 123.125 cal · P 0 / C 2.25 / F 1.5")).to_be_visible()
        checks()
        for mode in ("edit","aggregate","remove"):
            btn("Edit food totals: A legacy food").click()
            field("Edited calories (kcal)").fill("400")
            modify(ak,mode)
            expected=read(ak)
            btn("Save food totals").click()
            if mode=="aggregate":
                expect(words("That meal already has an imported total. Remove the total before replacing it with individual foods.")).to_be_visible()
            else:
                expect(words("That entry changed elsewhere. Reopen it before editing.")).to_be_visible()
            expect(btn("Cancel totals edit")).to_have_count(0)
            expect(btn("Previous day")).to_be_enabled()
            assert read(ak)==expected
            p.evaluate("([k,list])=>localStorage.setItem(k,JSON.stringify(list))",[ak,final]);p.reload()
        btn("Edit food totals: A legacy food").click()
        field("Edited calories (kcal)").fill("499")
        btn("Cancel totals edit").click()
        btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");go("/nutrition?day="+day)
        expect(btn("Edit food totals: A legacy food")).to_have_count(0)
        btn("Edit food totals: B legacy food").click()
        expect(field("Edited calories (kcal)")).to_have_value("225")
        btn("Cancel totals edit").click()
        assert read(ak)==final and read(bk)==seed[bk]
        assert not external,external
        checks()
        print(f"PASS {width}px: legacy totals (zero vs blank), persistence, exact macros and identity, guard, stale edit/remove, aggregate refusal, A/B, guest",flush=True)
        c.close()
    browser.close()
