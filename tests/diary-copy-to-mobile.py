"""Rendered Copy To regression, using only fictional accounts and loopback food logs."""
from pathlib import Path
fixture=Path(__file__).with_name("diary-copy-meal-mobile.py").read_text()
exec(compile(fixture.split("\nwith sync_playwright()",1)[0],"local-copy-to-fixture","exec"))
future=(today+datetime.timedelta(days=1)).isoformat()
for k in (gkey,ak):
    d=seed[k]["entries"] if k==gkey else seed[k]
    f="date" if k==gkey else "recordedOn"
    d.append(dict(d[0],id="unverified",name="Unverified source food",meal="snack",portion={"label":""},**{f:source}))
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
        def raw(k):return p.evaluate("k=>localStorage.getItem(k)",k)
        def rows(k):
            d=json.loads(raw(k));return d["entries"] if k==gkey else d
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def open_to():
            btn("Copy Breakfast to another day").click()
            expect(p.get_by_role("heading",name="Copy meal to")).to_be_visible()
            expect(btn("Previous day")).to_be_disabled()
            expect(btn("Preview meal")).to_be_disabled()
            check_width()
        def choose(d=target,meal="Lunch"):
            p.get_by_label("Destination date").fill(d)
            btn("To "+meal).click()
        def exercise(k,date_field,prefix,path):
            go(path+imported)
            original=raw(k); source_entries=rows(k)
            expect(words(prefix+"Imported source total")).to_be_visible()
            expect(btn("Copy Breakfast to another day")).to_have_count(0)
            go(path+source)
            expect(words("Unverified source food")).to_be_visible()
            expect(btn("Copy Snacks to another day")).to_have_count(0)
            expect(btn("Copy Lunch to another day")).to_have_count(0)
            open_to()
            p.get_by_label("Destination date").fill(target)
            expect(btn("Preview meal")).to_be_disabled() # Must select the target meal explicitly.
            for invalid in (source,future):
                choose(invalid);expect(btn("Preview meal")).to_be_disabled()
            choose(target,"Dinner");btn("Preview meal").click()
            expect(words("The destination has an imported meal total. Remove it before copying individual foods.")).to_be_visible()
            expect(btn("Copy this meal")).to_have_count(0)
            assert raw(k)==original
            choose();btn("Preview meal").click()
            expect(p.get_by_role("heading",name="2 foods to copy")).to_be_visible()
            expect(p.get_by_role("dialog").get_by_text(re.compile("^Copy into Lunch on "))).to_be_visible()
            expect(words(prefix+"Fixture oats · 160 kcal · 2 × 30 g")).to_be_visible()
            expect(words(prefix+"Legacy yogurt · 90 kcal · Serving size not recorded")).to_be_visible()
            assert raw(k)==original
            btn("Cancel meal copy").click()
            assert raw(k)==original
            for changed in ("legacy","existing"):
                open_to();choose();btn("Preview meal").click()
                p.evaluate("([k,id])=>navigator.locks.request(k,()=>{const v=JSON.parse(localStorage.getItem(k));const r=(Array.isArray(v)?v:v.entries).find(x=>x.id===id);r.calories+=1;localStorage.setItem(k,JSON.stringify(v));})",[k,changed])
                external_change=raw(k)
                btn("Copy this meal").click()
                expect(p.get_by_role("alert").filter(has_text="This meal changed after the preview. Review it again before copying.")).to_be_visible()
                assert raw(k)==external_change
                btn("Cancel meal copy").click()
                p.evaluate("([k,v])=>localStorage.setItem(k,v)",[k,original]);p.reload()
            open_to();choose();btn("Preview meal").click()
            btn("Copy this meal").evaluate("(el)=>{el.click();el.click()}")
            expect(p.get_by_text(re.compile("^Meal copied to Lunch on "))).to_be_visible()
            # Copy To stays on the source Diary day and does not disturb any original row.
            expect(words(prefix+"Fixture oats")).to_be_visible()
            copied=rows(k)[:2]
            assert rows(k)[2:]==source_entries
            assert len({r["id"] for r in copied})==2
            for result,want in zip(copied,source_entries[:2]):
                assert result["id"].startswith("meal-copy:")
                assert result[date_field]==target and result["meal"]=="lunch"
                assert dict(result,id=want["id"],meal=want["meal"],**{date_field:want[date_field]})==want
            go(path+target)
            expect(btn("Edit portion: "+prefix+"Fixture oats")).to_be_visible()
            expect(words("2 × 30 g")).to_be_visible()
            check_width()
        exercise(gkey,"date","","/food-log?day=")
        signin("a");exercise(ak,"recordedOn","Owner A ","/nutrition?day=")
        go("/nutrition?day="+source)
        # Start a confirmation that is waiting on the first owner's lock, then switch owner.
        hold=c.new_page();hold.goto(base+"/today",wait_until="domcontentloaded")
        hold.get_by_role("button",name="Account menu",exact=True).wait_for()
        hold.evaluate("k=>new Promise(ready=>{void navigator.locks.request(k,()=>new Promise(release=>{window.releaseFixtureLock=release;ready();}));})",ak)
        before=raw(ak)
        open_to();choose();btn("Preview meal").click();btn("Copy this meal").click()
        hold.wait_for_function("k=>navigator.locks.query().then(state=>state.pending.some(lock=>lock.name===k))",arg=ak)
        hold.get_by_role("button",name="Account menu",exact=True).click()
        hold.get_by_role("button",name="Account",exact=True).click()
        hold.get_by_text("Sign out",exact=True).click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        hold.evaluate("window.releaseFixtureLock()")
        hold.wait_for_function("k=>navigator.locks.query().then(state=>![...state.pending,...state.held].some(lock=>lock.name===k))",arg=ak)
        assert raw(ak)==before
        hold.close()
        signin("b");go("/nutrition?day="+source)
        open_to();choose();btn("Preview meal").click()
        expect(words("Owner B only · 30 kcal · Serving size not recorded")).to_be_visible()
        expect(p.get_by_role("dialog").get_by_text("Owner A",exact=False)).to_have_count(0)
        btn("Cancel meal copy").click()
        assert rows(bk)==seed[bk] and raw(ak)==before
        assert not external,external
        print(f"PASS {width}px: explicit Copy To preview, aggregate/invalid/stale refusal, portions, source unchanged, duplicate and queued sign-out guards, A/B",flush=True)
        c.close()
    browser.close()
