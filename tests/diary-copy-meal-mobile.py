"""Rendered, loopback-only meal Copy From checks with fictional owners and food data."""
from pathlib import Path
fixture=Path(__file__).with_name("nutrition-report-mobile.py").read_text()
exec(compile(fixture.split("\nsrv=ThreadingHTTPServer",1)[0],"local-copy-meal-fixture","exec"))
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
target=(today-datetime.timedelta(days=2)).isoformat()
source=(today-datetime.timedelta(days=5)).isoformat()
imported=(today-datetime.timedelta(days=6)).isoformat()
tomorrow=(today+datetime.timedelta(days=1)).isoformat()
gkey="pulsepilot.guest-food-diary.v1"
ak="pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
bk="pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
def row(id,name,d,meal,calories,portion=None):
    result=dict(id=id,name=name,date=d,meal=meal,calories=calories,protein=4,carbohydrates=8,fat=2)
    if portion:result["portion"]=portion
    return result
def account(r):
    v=dict(r);v["recordedOn"]=v.pop("date")
    for a,b in (("protein","proteinGrams"),("carbohydrates","carbsGrams"),("fat","fatGrams")):v[b]=v.pop(a)
    return v
pmeta=dict(label="30 g",amount=2,perPortion=dict(calories=80,protein=2,carbohydrates=4,fat=1))
grows=[row("oats","Fixture oats",source,"breakfast",160,pmeta),row("legacy","Legacy yogurt",source,"breakfast",90),
       row("other-source","Dinner stays separate",source,"dinner",30),
       row("existing","Existing destination food",target,"lunch",40),
       row("meal-total:src","Imported source total",imported,"breakfast",170),
       row("meal-total:target","Imported destination total",target,"dinner",180)]
seed={gkey:{"entries":grows,"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))},
      ak:[account(dict(row,name="Owner A "+row["name"])) for row in grows],
      bk:[account(row("b-only","Owner B only",source,"breakfast",30))]}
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
        def raw(k):return p.evaluate("k=>localStorage.getItem(k)",k)
        def rows(k):
            x=json.loads(raw(k));return x["entries"] if k==gkey else x
        def reset(k,before):p.evaluate("([k,v])=>localStorage.setItem(k,v)",[k,before]);p.reload()
        def change(k,id,delta=1):
            p.evaluate("([k,id,d])=>navigator.locks.request(k,()=>{const v=JSON.parse(localStorage.getItem(k));const r=(Array.isArray(v)?v:v.entries).find(x=>x.id===id);r.calories+=d;localStorage.setItem(k,JSON.stringify(v));})",[k,id,delta])
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def choose(d=source,meal="Breakfast"):
            p.get_by_label("Source date").fill(d)
            btn("From "+meal).click()
        def open_copy(meal="Lunch"):
            btn("Copy from another day for "+meal).click()
            expect(p.get_by_role("heading",name="Copy meal from")).to_be_visible()
            expect(btn("Previous day")).to_be_disabled()
            check_width()
        def exercise(k,date_field,prefix):
            original=raw(k)
            original_entries=rows(k)
            open_copy()
            for bad in (target,tomorrow):
                choose(bad);expect(btn("Preview meal")).to_be_disabled()
            choose(imported);btn("Preview meal").click()
            expect(words("This source meal has an imported total, not verified individual foods.")).to_be_visible()
            assert raw(k)==original
            choose();btn("Preview meal").click()
            expect(p.get_by_role("heading",name="2 foods to copy")).to_be_visible()
            expect(words(prefix+"Fixture oats · 160 kcal · 2 × 30 g")).to_be_visible()
            expect(words(prefix+"Legacy yogurt · 90 kcal · Serving size not recorded")).to_be_visible()
            expect(p.get_by_role("dialog").get_by_text("Dinner stays separate",exact=False)).to_have_count(0)
            assert raw(k)==original
            btn("Cancel meal copy").click();expect(btn("Previous day")).to_be_enabled()
            assert raw(k)==original
            open_copy("Dinner");choose();btn("Preview meal").click()
            expect(words("The destination has an imported meal total. Remove it before copying individual foods.")).to_be_visible()
            expect(btn("Copy this meal")).to_have_count(0)
            btn("Cancel meal copy").click()
            assert raw(k)==original
            for changed in ("legacy","existing"):
                open_copy();choose();btn("Preview meal").click()
                change(k,changed)
                external_change=raw(k)
                btn("Copy this meal").click()
                expect(words("This meal changed after the preview. Review it again before copying.")).to_be_visible()
                assert raw(k)==external_change
                assert not any(r["id"].startswith("meal-copy:") for r in rows(k))
                btn("Cancel meal copy").click()
                reset(k,original)
            open_copy();choose();btn("Preview meal").click()
            p.evaluate("Object.defineProperty(navigator,'locks',{value:undefined,configurable:true})")
            btn("Copy this meal").click()
            expect(p.get_by_role("dialog").get_by_text("This browser cannot safely copy a meal. Nothing was copied.",exact=True)).to_be_visible()
            assert raw(k)==original
            p.evaluate("delete navigator.locks")
            btn("Cancel meal copy").click()
            open_copy();choose();btn("Preview meal").click()
            btn("Copy this meal").evaluate("(el)=>{el.click();el.click()}")
            expect(words("Meal copied to this date.")).to_be_visible()
            copied=[r for r in rows(k) if r["id"].startswith("meal-copy:")]
            assert len(copied)==2 and len({r["id"] for r in copied})==2,copied
            expected=original_entries[:2]
            for result,want in zip(copied,expected):
                assert dict(result,id=want["id"],meal=want["meal"],**{date_field:want[date_field]})==want
                assert result[date_field]==target and result["meal"]=="lunch"
            assert rows(k)[2:]==original_entries
            p.reload()
            expect(btn("Edit portion: "+prefix+"Fixture oats")).to_be_visible()
            expect(btn("Edit portion: "+prefix+"Legacy yogurt")).to_have_count(0)
            check_width()
        go("/food-log?day="+target);exercise(gkey,"date","")
        signin("a");go("/nutrition?day="+target);exercise(ak,"recordedOn","Owner A ")
        open_copy();choose();btn("Preview meal").click();btn("Cancel meal copy").click()
        btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");go("/nutrition?day="+target)
        before=raw(bk)
        open_copy();choose();btn("Preview meal").click()
        expect(words("Owner B only · 30 kcal · Serving size not recorded")).to_be_visible()
        expect(p.get_by_role("dialog").get_by_text("Owner A",exact=False)).to_have_count(0)
        btn("Cancel meal copy").click()
        assert raw(bk)==before
        assert not external,external
        print(f"PASS {width}px: copy preview/cancel, atomic historical date/meal, legacy/known portions, aggregate and stale refusal, double-click, owner isolation",flush=True)
        c.close()
    browser.close()
