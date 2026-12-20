"""Saved-meal serving integrity in guest and fictional signed-in phone Diary."""
from pathlib import Path
fixture=Path(__file__).with_name("nutrition-report-mobile.py").read_text()
exec(compile(fixture.split("\nsrv=ThreadingHTTPServer",1)[0],"local-saved-meal-fixture","exec"))
today=datetime.datetime.now(ZoneInfo("America/Chicago")).date()
target=(today-datetime.timedelta(days=3)).isoformat()
source=(today-datetime.timedelta(days=7)).isoformat()
owner=lambda i,s:"pulsepilot.account.v1."+ids[i]+".pulsepilot."+s
ak=owner("a","food-log");bk=owner("b","food-log");am=owner("a","saved-meals");bm=owner("b","saved-meals")
gkey="pulsepilot.guest-food-diary.v1"
baseg=dict(id="guest-keep",name="Guest-only sample",date=target,meal="lunch",calories=22,protein=1,carbohydrates=2,fat=3)
baseitem=dict(recordedOn=source,meal="breakfast",calories=120,proteinGrams=6,carbsGrams=15,fatGrams=3)
portion=dict(label="42 g",amount=1.5,perPortion=dict(calories=80,protein=4,carbohydrates=10,fat=2))
a_items=[dict(baseitem,id="valid-template",name="A known label",portion=portion),
         dict(baseitem,id="legacy-template",name="A old no-serving entry"),
         dict(baseitem,id="bad-template",name="A mismatched serving",portion=dict(portion,amount=2)),
         dict(baseitem,id="malformed-template",name="A malformed serving",portion=dict(portion,label=""))]
b_items=[dict(baseitem,id="b-template",name="B known label",portion=portion)]
seed={am:[dict(id="am",name="A reusable meal",meal="breakfast",items=a_items)],
      bm:[dict(id="bm",name="B reusable meal",meal="breakfast",items=b_items)],
      ak:[dict(baseitem,id="meal-total:target",name="Imported breakfast total",recordedOn=target)],
      bk:[],
      gkey:{"entries":[baseg],"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))}}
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
        def btn(label):return p.get_by_role("button",name=label,exact=True)
        def words(label):return p.get_by_text(label,exact=True)
        def raw(k):return p.evaluate("k=>localStorage.getItem(k)",k)
        def rows(k):return json.loads(raw(k))
        def signin(k):
            go("/sign-in");p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click();btn("Account menu").wait_for()
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        # Guest's existing individual actions stay independent of saved account meals.
        go("/food-log?day="+target)
        expect(words("Guest-only sample")).to_be_visible()
        expect(btn("Saved foods, meals & recipes")).to_have_count(0)
        guest_before=raw(gkey)
        signin("a");go("/nutrition?quick=food&day="+target)
        saved=raw(am)
        btn("Saved foods, meals & recipes").click()
        add=btn("Add saved meal: A reusable meal")
        expect(add).to_be_visible()
        expect(btn("Add saved meal: B reusable meal")).to_have_count(0)
        add.click()
        expect(words("That meal already has an imported total. Remove the total before replacing it with individual foods.")).to_be_visible()
        assert rows(ak)==seed[ak] and raw(am)==saved
        btn("Lunch").click()
        expect(btn("Previous day")).to_be_disabled()
        add.evaluate("(el)=>{el.click();el.click()}")
        expect(p.get_by_text("Saved to Lunch on",exact=False)).to_be_visible()
        added=rows(ak)[:-1]
        assert len(added)==4 and len({r["id"] for r in added})==4
        for result,want in zip(added,a_items):
            assert result["id"]!=want["id"]
            assert result["recordedOn"]==target and result["meal"]=="lunch"
            assert [result[k] for k in ("calories","proteinGrams","carbsGrams","fatGrams")]==[120,6,15,3]
        assert added[0].get("portion")==portion,"valid template serving was lost"
        assert all("portion" not in r for r in added[1:])
        assert rows(ak)[-1:]==seed[ak] and rows(bk)==[] and raw(am)==saved
        expect(btn("Edit portion: A known label")).to_be_visible()
        for name in ("A old no-serving entry","A mismatched serving","A malformed serving"):
            expect(btn("Edit food totals: "+name)).to_be_visible()
        check_width()
        p.reload()
        btn("Edit portion: A known label").click()
        expect(p.get_by_label("Edited number of portions")).to_have_value("1.5")
        p.get_by_label("Edited number of portions").fill("2")
        btn("Save portion").click()
        expect(words("2 × 42 g")).to_be_visible()
        changed=rows(ak)[0]
        assert changed["calories"]==160 and changed["portion"]["amount"]==2
        assert raw(am)==saved and changed["id"]==added[0]["id"]
        btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");go("/nutrition?day="+target)
        btn("Saved foods, meals & recipes").click()
        expect(btn("Add saved meal: B reusable meal")).to_be_visible()
        expect(btn("Add saved meal: A reusable meal")).to_have_count(0)
        expect(btn("Edit portion: A known label")).to_have_count(0)
        assert rows(bk)==[] and raw(gkey)==guest_before and not external,external
        check_width()
        print(f"PASS {width}px: saved meal to historical Lunch; validated editable portion, legacy/malformed guarded, duplicate and aggregate refusal, owner and guest isolation",flush=True)
        c.close()
    browser.close()
