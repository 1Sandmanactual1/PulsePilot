"""Rendered Diary quick-add regression at 320/393px against a loopback-only export."""
from pathlib import Path
fixture = Path(__file__).with_name("diary-portions-mobile.py").read_text()
exec(compile(fixture.split("with sync_playwright()",1)[0].split("\nsrv=ThreadingHTTPServer",1)[0], "local-portion-fixture", "exec"))
from collections import Counter
calls=Counter()
def product(i,name):
    return dict(label_product,fdcId=i,description=name,summary={"serving":"99 g","calories":500})
products=[dict(product(1,"Quick Yogurt"),summary=dict(serving="28 g",calories=100)),
          product(2,"Incomplete Yogurt"),product(3,"Unavailable Yogurt"),product(4,"Slow Yogurt"),
          dict(product(5,"Quick Yogurt"),summary=dict(serving="54 g",calories=210)),
          dict(product(6,"Quick Yogurt"),summary=None),
          dict(product(7,"Quick Yogurt"),summary=dict(serving="28 g",calories=100))]
food="Fixture Foods · Quick Yogurt"
old=(datetime.datetime.now(ZoneInfo("America/Chicago")).date()-datetime.timedelta(days=3)).isoformat()
guest_key="pulsepilot.guest-food-diary.v1"
ak="pulsepilot.account.v1."+ids["a"]+".pulsepilot.food-log"
bk="pulsepilot.account.v1."+ids["b"]+".pulsepilot.food-log"
g=dict(id="legacy-g",name="Legacy guest food",date=old,meal="lunch",calories=42,protein=2,carbohydrates=4,fat=1)
a=dict(id="legacy-a",name="Legacy account food",recordedOn=old,meal="lunch",calories=42,proteinGrams=2,carbsGrams=4,fatGrams=1)
seed={guest_key:{"entries":[g,dict(g,id="meal-total:fixture",meal="dinner")],"targets":dict.fromkeys(("calories","protein","carbohydrates","fat"))},
      ak:[a,dict(a,id="meal-total:fixture",meal="dinner")],bk:[dict(a,id="owner-b",name="Owner B food")]}
class QuickFixture(PortionFixture):
    def do_POST(self):
        if self.path_only()!="/api/food-data": return super().do_POST()
        body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if body.get("action")=="search": return self.send_json({"products":products})
        i=body.get("fdcId")
        calls[i]+=1
        if i in (3,6):return self.send_json({},503)
        if i==4:time.sleep(.75)
        if i in (1,5):time.sleep(.2)
        row=products[i-1]
        return self.send_json({"label":dict(row,serving="98 g" if i==5 else "150 g",nutrients=None if i==2 else dict(
          calories=260 if i==5 else 140,protein=11,carbohydrates=18,fat=2.5))})
srv=ThreadingHTTPServer(("127.0.0.1",19388),QuickFixture)
threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"),headless=True,args=["--no-sandbox"])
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
        def quick(name,hint=""):return btn("Quick add one serving of Fixture Foods "+name+" Yogurt"+hint)
        chosen=", listed 28 g · 100 kcal, result 1"
        alternate=", listed 54 g · 210 kcal"
        missing=", result 6"
        duplicate=", listed 28 g · 100 kcal, result 7"
        def words(name):return p.get_by_text(name,exact=True)
        def rows(k):
            d=p.evaluate("k=>JSON.parse(localStorage.getItem(k))",k)
            return d["entries"] if k==guest_key else d
        def check_width():assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        def signin(k):
            go("/sign-in")
            p.get_by_placeholder("you@example.com").fill(k+"@example.invalid")
            p.get_by_placeholder("At least 8 characters").fill("fictional-local-only")
            words("Sign in to PulsePilot").click()
            btn("Account menu").wait_for()
        def search(meal="Lunch"):
            btn("Log food for "+meal).click()
            p.get_by_label("Search food name, brand, or barcode",exact=True).fill("fixture yogurt")
            btn("Search foods").click()
            expect(quick("Quick",chosen)).to_be_visible()
            check_width()
        def exercise(k,field):
            before=rows(k)
            search()
            expect(btn("Previous day")).to_be_disabled()
            for suffix in (chosen,alternate,missing,duplicate):
                expect(quick("Quick",suffix)).to_have_count(1)
            assert p.get_by_role("button",name=re.compile("^Quick add one serving of Fixture Foods Quick Yogurt")).count()==4
            btn("Recent").click()
            expect(p.get_by_role("button",name=re.compile("Legacy .* food")).last).to_be_visible()
            expect(p.get_by_role("button",name=re.compile("Quick add one serving"))).to_have_count(0)
            btn("Search").click()
            p.get_by_role("button",name=re.compile("^Quick Yogurt.*54 g")).click()
            expect(words("One portion: 98 g")).to_be_visible()
            expect(words("260 kcal · 11 g protein · 18 g carbs · 2.5 g fat")).to_be_visible()
            expect(p.get_by_label("Number of portions")).to_have_value("1")
            btn("Back to food results").click()
            assert rows(k)==before
            quick("Incomplete").click()
            expect(words("A complete serving is not available for this food. Open its details or enter it manually.")).to_be_visible()
            quick("Unavailable").click()
            expect(words("Packaged-food lookup is unavailable. You can still enter the label manually.")).to_be_visible()
            expect(quick("Quick",chosen)).to_be_enabled()
            assert rows(k)==before
            previous=calls[6]
            quick("Quick",missing).click()
            expect(words("Packaged-food lookup is unavailable. You can still enter the label manually.")).to_be_visible()
            assert calls[6]==previous+1 and rows(k)==before
            previous=calls[4]
            quick("Slow").click()
            btn("Cancel food entry").click()
            search()
            # Wait for the cancelled label handler to finish after a new picker is open.
            p.wait_for_timeout(900)
            assert calls[4]==previous+1 and rows(k)==before
            previous=calls[1]
            quick("Quick",chosen).evaluate("(el)=>{el.click(); el.click()}")
            expect(btn("Edit portion: "+food)).to_be_visible()
            saved=[r for r in rows(k) if r["name"]==food]
            assert calls[1]==previous+1 and len(saved)==1,saved
            row=saved[0]
            assert row[field]==old and row["meal"]=="lunch" and row["calories"]==140
            assert row["portion"]=={"label":"150 g","amount":1,"perPortion":dict(calories=140,protein=11,carbohydrates=18,fat=2.5)}
            assert rows(k)[1:]==before
            search("Dinner")
            quick("Quick",chosen).click()
            expect(words("That meal already has an imported total. Remove the total before replacing it with individual foods.")).to_be_visible()
            assert len(rows(k))==len(before)+1
            btn("Cancel food entry").click()
            search("Snacks")
            previous=calls[5]
            quick("Quick",alternate).click()
            expect(words("1 × 98 g")).to_be_visible()
            assert calls[5]==previous+1
            second=rows(k)[0]
            assert second[field]==old and second["meal"]=="snack" and second["calories"]==260
            p.reload()
            expect(words("1 × 150 g")).to_be_visible()
            check_width()
        go("/food-log?day="+old);exercise(guest_key,"date")
        signin("a");go("/nutrition?day="+old);exercise(ak,"recordedOn")
        btn("Account menu").click();btn("Account").click();words("Sign out").click()
        expect(p.get_by_placeholder("you@example.com")).to_be_visible()
        signin("b");go("/nutrition?day="+old)
        expect(words("Owner B food")).to_be_visible()
        expect(words(food)).to_have_count(0)
        assert rows(bk)==seed[bk]
        assert not external,external
        print(f"PASS {width}px: unique duplicate labels and correct IDs, detail tap, validated one-portion +, stale cancel, missing/error, double-tap, reload, owner isolation",flush=True)
        c.close()
    browser.close()
