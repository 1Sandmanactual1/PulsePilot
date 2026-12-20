"""Rendered signed-in My Meals food picker, with all records fictional and loopback-only."""
from pathlib import Path
fixture=Path(__file__).with_name("diary-saved-meal-portion-mobile.py").read_text()
exec(compile(fixture.split("\nwith sync_playwright()",1)[0],"local-my-meals-fixture","exec"))
# Unverified aggregate or malformed nutrient values cannot become a meal in this picker.
seed[am]+=[dict(id="bad",name="A unsafe meal",meal="breakfast",items=[dict(a_items[0],id="meal-total:untrusted")])]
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
        def btn(label):return p.get_by_role("button",name=label,exact=True)
        def words(label):return p.get_by_text(label,exact=True)
        def raw(k):return p.evaluate("k=>localStorage.getItem(k)",k)
        def rows(k):return json.loads(raw(k))
        def width_ok():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def open_meal(name="A reusable meal",meal="Lunch"):
            btn("Log food for "+meal).click()
            expect(btn("Previous day")).to_be_disabled()
            btn("My Meals").click()
            expect(p.get_by_role("heading",name="Your saved meals")).to_be_visible()
            expect(btn("Log saved meal")).to_have_count(0)
            p.get_by_role("button",name=re.compile("^"+name)).click()
            expect(p.get_by_role("heading",name="Review saved meal")).to_be_visible()
            width_ok()
        go("/food-log?day="+target)
        guest_before=raw(gkey)
        btn("Log food for Lunch").click()
        expect(btn("My Meals")).to_have_count(0)
        btn("Cancel food entry").click()
        signin("a");go("/nutrition?day="+target)
        a_initial=raw(ak); saved=raw(am)
        open_meal()
        expect(words("A known label · 120 kcal · 1.5 × 42 g")).to_be_visible()
        expect(words("A old no-serving entry · 120 kcal · Serving size not recorded")).to_be_visible()
        expect(words("A malformed serving · 120 kcal · Serving size not recorded")).to_be_visible()
        expect(words("A mismatched serving · 120 kcal · Serving size not recorded")).to_be_visible()
        assert raw(ak)==a_initial
        btn("Back to My Meals").click()
        expect(p.get_by_role("button",name=re.compile("^A unsafe meal"))).to_have_count(0)
        expect(p.get_by_role("button",name=re.compile("^B reusable meal"))).to_have_count(0)
        btn("Cancel food entry").click()
        expect(btn("Previous day")).to_be_enabled()
        assert raw(ak)==a_initial
        open_meal(meal="Breakfast")
        btn("Log saved meal").click()
        expect(p.get_by_role("alert").filter(has_text="That meal already has an imported total.")).to_be_visible()
        assert raw(ak)==a_initial
        btn("Cancel food entry").click()
        open_meal()
        p.evaluate("k=>{const list=JSON.parse(localStorage.getItem(k));list[0].items[1].calories=155;localStorage.setItem(k,JSON.stringify(list));}",am)
        changed_template=raw(am)
        btn("Log saved meal").click()
        expect(p.get_by_role("alert").filter(has_text="This saved meal changed after review.")).to_be_visible()
        assert raw(am)==changed_template and raw(ak)==a_initial
        p.get_by_role("button",name=re.compile("^A reusable meal")).click()
        expect(words("A old no-serving entry · 155 kcal · Serving size not recorded")).to_be_visible()
        assert raw(am)==changed_template and raw(ak)==a_initial
        btn("Cancel food entry").click()
        p.evaluate("([k,v])=>localStorage.setItem(k,v)",[am,saved]);p.reload()
        open_meal()
        btn("Log saved meal").evaluate("(el)=>{el.click();el.click()}")
        expect(p.get_by_text("Saved to Lunch on",exact=False)).to_be_visible()
        added=rows(ak)[:-1]
        assert len(added)==4 and len({r["id"] for r in added})==4
        assert added[0].get("portion")==portion and all("portion" not in r for r in added[1:])
        assert all(r["recordedOn"]==target and r["meal"]=="lunch" and r["calories"]==120 for r in added)
        assert rows(ak)[-1:]==seed[ak] and raw(am)==saved and raw(gkey)==guest_before
        expect(btn("Edit portion: A known label")).to_be_visible()
        a_after=raw(ak)
        holder=c.new_page();holder.goto(base+"/today",wait_until="domcontentloaded")
        holder.get_by_role("button",name="Account menu",exact=True).wait_for()
        holder.evaluate("k=>new Promise(ready=>{void navigator.locks.request(k,()=>new Promise(release=>{window.releaseFixtureLock=release;ready();}));})",ak)
        open_meal();btn("Log saved meal").click()
        holder.wait_for_function("k=>navigator.locks.query().then(state=>state.pending.some(lock=>lock.name===k))",arg=ak)
        holder.get_by_role("button",name="Account menu",exact=True).click()
        holder.get_by_role("button",name="Account",exact=True).click()
        holder.get_by_text("Sign out",exact=True).click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        holder.evaluate("window.releaseFixtureLock()")
        holder.wait_for_function("k=>navigator.locks.query().then(state=>![...state.pending,...state.held].some(lock=>lock.name===k))",arg=ak)
        assert raw(ak)==a_after
        holder.close()
        signin("b");go("/nutrition?day="+target)
        open_meal("B reusable meal")
        expect(p.get_by_role("dialog").get_by_text("A reusable meal",exact=False)).to_have_count(0)
        btn("Log saved meal").click()
        expect(p.get_by_text("Saved to Lunch on",exact=False)).to_be_visible()
        b=rows(bk)
        assert len(b)==1 and b[0]["name"]=="B known label" and b[0]["recordedOn"]==target and b[0]["meal"]=="lunch"
        assert raw(ak)==a_after and raw(gkey)==guest_before and not external, external
        width_ok()
        print(f"PASS {width}px: owned My Meals, review/cancel/explicit add, known vs legacy/malformed, stale/aggregate, one batch, signout, guest no tab",flush=True)
        c.close()
    browser.close()
