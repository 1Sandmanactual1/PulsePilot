import re
from runpy import run_path
import os, sys, time, json, base64, threading, subprocess
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
dist=Path(sys.argv[1]).resolve()
fixture_path=Path(sys.argv[2]).resolve()
activity=run_path(str(Path(__file__).with_name("completed-activity-fixtures.py")))
provider_bridge=Path(__file__).with_name('coach-import-provider-boundary.cjs').resolve()
now=int(time.time())
ids={'a':'11111111-1111-4111-8111-111111111111','b':'22222222-2222-4222-8222-222222222222'}
def enc(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
users={k:{'id':i,'email':k+'@example.invalid','role':'authenticated','aud':'authenticated','app_metadata':{},'user_metadata':{},'created_at':'2026-01-01T00:00:00Z'} for k,i in ids.items()}
jwt={k:enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':u['id'],'aud':'authenticated','exp':now+3600})+'.dGVzdA' for k,u in users.items()}
state={'a':False,'b':False}; weights={'a':207,'b':181}; attempts=[];  seen=[]; release_a=threading.Event(); started_a=threading.Event()
class Handler(SimpleHTTPRequestHandler):
 def __init__(self,*a,**kw):super().__init__(*a,directory=str(dist),**kw)
 def method(self):return urlsplit(self.path).path
 def fixture(self):return next((k for k,t in jwt.items() if self.headers.get('Authorization')=='Bearer '+t),None)
 def write_json(self,value,status=200):
  b=json.dumps(value).encode();self.send_response(status);self.send_header('content-type','application/json');self.send_header('cache-control','no-store');self.send_header('content-length',str(len(b)));self.end_headers()
  try:self.wfile.write(b)
  except BrokenPipeError:pass
 def body(self):return json.loads(self.rfile.read(int(self.headers.get('Content-Length','0'))) or '{}')
 def do_GET(self):
  p=self.method()
  if p=='/auth/v1/user':return self.write_json(users.get(self.fixture()),200 if self.fixture() else 401)
  if p=='/rest/v1/user_profiles':
   who=self.fixture()
   if not who:return self.write_json({},401)
   return self.write_json({'id':ids[who],'full_name':'Fictional '+who.upper(),'age':35,'current_weight_lb':weights[who],'goal':'hypertrophy'})
  if p.startswith('/rest/v1/'):return self.write_json([])
  if p=='/api/owner-coach':return self.write_json({'enabled':state[self.fixture()]},200) if self.fixture() else self.write_json({'error':'account'},401)
  if p in ('/sign-in','/today','/settings','/guest','/guest-settings','/training','/nutrition','/insights','/check-ins'):self.path=p+'.html'
  return super().do_GET()
 def do_POST(self):
  p=self.method()
  if p=='/auth/v1/token':
   who=self.body().get('email','')[0:1]
   return self.write_json({'access_token':jwt[who],'token_type':'bearer','expires_in':3600,'expires_at':now+3600,'refresh_token':'fictional-refresh-'+who,'user':users[who]})
  if p=='/auth/v1/logout':return self.write_json({})
  if p.startswith('/rest/v1/'):return self.write_json([])
  if p!='/api/owner-coach':return self.write_json({},404)
  who=self.fixture()
  if not who or not state[who]:return self.write_json({'error':'consent_required'},403)
  data=self.body()
  answer=json.loads(subprocess.check_output(['node',str(provider_bridge)],input=json.dumps({'subject':ids[who],'allowed':state[who],'body':data}),text=True))
  seen.append((who,data,answer['capture']))
  return self.write_json(answer['result']['body'],answer['result']['status'])
 def do_PATCH(self):
  if self.method()!='/rest/v1/user_profiles':return self.write_json({},404)
  who=self.fixture()
  data=self.body()
  if not who or ('id=eq.'+ids[who]) not in urlsplit(self.path).query or 'id' in data:return self.write_json({},403)
  attempts.append((who,data['current_weight_lb']))
  if data['current_weight_lb']==190:return self.write_json({'code':'42501','message':'test denial'},403)
  weights[who]=data['current_weight_lb']
  return self.write_json({'id':ids[who],**data})
 def do_PUT(self):
  if self.method()!='/api/owner-coach' or not self.fixture():return self.write_json({},401)
  body=self.body()
  if set(body)!= {'allow','version'} or body['version']!='coach-owner-v2':return self.write_json({},400)
  state[self.fixture()]=body['allow']
  return self.write_json({'enabled':body['allow']})
srv=ThreadingHTTPServer(('127.0.0.1',19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
base='http://127.0.0.1:19388'


with sync_playwright() as w:
 browser=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox'])
 ctx=browser.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2)
 p=ctx.new_page()
 def button(name):
  return p.get_by_role('button',name=name,exact=True)
 def signin(who):
  p.goto(base+'/sign-in');p.get_by_placeholder('you@example.com').fill(who+'@example.invalid')
  p.get_by_placeholder('At least 8 characters').fill('fictional-local-only')
  p.get_by_text('Sign in to PulsePilot',exact=True).click();button('Open AI coach').wait_for(timeout=10000)
 def settings():button('Account settings').click()
 def training():p.get_by_role('tab',name='Training',exact=True).click()
 def day(d):
  p.get_by_label('Workout date',exact=True).fill(d)
  expect(p.get_by_label('Workout date',exact=True)).to_have_value(d)
 signin('a');settings()
 weight=p.get_by_role('textbox',name='Current weight (lb)',exact=True)
 expect(weight).to_have_value('207')
 weight.fill('195');button('Save profile').click()
 p.get_by_text('Profile saved.',exact=True).wait_for()
 p.reload();expect(weight).to_have_value('195')
 weight.fill('190');button('Save profile').click()
 p.get_by_text('Couldn’t confirm the profile save. Your edits are still here. Try again.',exact=True).wait_for()
 expect(weight).to_have_value('190');p.reload();expect(weight).to_have_value('195')
 assert weights=={'a':195,'b':181} and attempts==[('a',195),('a',190)]
 file=p.get_by_label('Choose workout history file',exact=True)
 expect(file).to_have_count(1)
 file.set_input_files(str(fixture_path))
 button('Import native backup to original dates').click(timeout=18000)
 p.get_by_text('Imported 4 native backup sets on their original dates.',exact=True).wait_for()
 def upload(name,content):
  file.set_input_files({'name':name,'mimeType':'application/octet-stream','buffer':content})
 upload('export.xml',activity['APPLE'])
 button('Import completed Apple Health sessions').click()
 expect(p.get_by_text('Imported 1 completed Apple Health session.',exact=True)).to_be_visible()
 upload('export.zip',activity['apple_zip']())
 expect(p.get_by_text('0 new Apple Health sessions; 1 already imported; 0 conflicting matches.',exact=True)).to_be_visible()
 upload('later-conflict.xml',activity['APPLE'].replace(b'totalDistance="1"',b'totalDistance="2"'))
 expect(p.get_by_text('0 new Apple Health sessions; 0 already imported; 1 conflicting matches.',exact=True)).to_be_visible()
 expect(button('Import completed Apple Health sessions')).to_be_disabled()
 upload('activity.tcx',activity['TCX'])
 button('Import completed activities').click()
 expect(p.get_by_text('Imported 1 completed TCX activities.',exact=True)).to_be_visible()
 upload('activity.fit',activity['fit']())
 button('Import completed FIT sessions').click()
 expect(p.get_by_text('Imported 1 completed FIT session.',exact=True)).to_be_visible()
 upload('invalid.fit',b'incomplete')
 expect(p.get_by_text('Choose a Garmin activity FIT file up to 4 MB.',exact=True)).to_be_visible()
 p.reload();training();day('2026-12-05')
 combined=p.get_by_role('heading',name=re.compile('Imported activities on')).locator('..')
 expect(combined.get_by_text(re.compile(r'Walking.*25 min.*1.61 km'))).to_be_visible()
 expect(combined.get_by_text(re.compile(r'Biking.*30 min.*7.2 km'))).to_be_visible()
 expect(combined.get_by_text(re.compile(r'Running.*15 min.*2.5 km'))).to_be_visible()
 expect(p.get_by_text('ignored-private-marker',exact=False)).to_have_count(0)
 expect(p.get_by_role('heading',name=re.compile('Imported workout on'))).to_have_count(0)
 day('2026-12-06')
 expect(p.get_by_role('heading',name=re.compile('Imported activities on'))).to_have_count(0)
 training();day('2026-12-07')
 p.get_by_role('heading',name=re.compile('Imported workout on')).wait_for()
 assert p.get_by_text('Fictional Press',exact=True).count()==2
 expect(p.get_by_text('Fictional Run',exact=True)).to_have_count(0)
 day('2026-12-14');expect(p.get_by_text('Fictional Press',exact=True)).to_have_count(0)
 button('Copy workout from another date').click()
 p.get_by_label('Copy workout source date',exact=True).fill('2026-12-07')
 button('Copy to selected date').click()
 p.get_by_text('Workout copied as a plan. No sets were marked complete.',exact=True).wait_for()
 expect(p.get_by_text('Planned sets · not logged',exact=True)).to_be_visible()
 p.reload();day('2026-12-14')
 expect(p.get_by_text('Planned sets · not logged',exact=True)).to_be_visible()
 button('Copy workout from another date').click()
 p.get_by_label('Copy workout source date',exact=True).fill('2026-12-07')
 button('Copy to selected date').click()
 expect(p.get_by_text('This date already has a workout. Pick an empty date so nothing gets overwritten.',exact=True)).to_be_visible()
 button('Cancel copy').click();day('2026-12-07')
 expect(p.get_by_text('Fictional Press',exact=True)).to_have_count(2)
 day('2026-12-08');expect(p.get_by_text('Fictional Run',exact=True)).to_have_count(2)
 expect(p.get_by_text('Fictional Press',exact=True)).to_have_count(0)
 settings();p.get_by_text('Sign out',exact=True).click()
 p.get_by_placeholder('you@example.com').wait_for()
 p.goto(base+'/guest')
 expect(p.get_by_text(re.compile('min reported duration|FIT activity history|TCX activity history'))).to_have_count(0)
 signin('b');training();day('2026-12-05')
 expect(p.get_by_role('heading',name=re.compile('Imported activities on'))).to_have_count(0)
 day('2026-12-07')
 expect(p.get_by_text('Fictional Press',exact=True)).to_have_count(0)
 settings();expect(weight).to_have_value('181')
 assert p.evaluate('document.documentElement.scrollWidth <= 390')
 print('PASS 390px signed-in Apple XML and ZIP dedupe, conflicting activity no overwrite, synthetic FIT and TCX, invalid FIT, original source dates and units, no fabricated sets, no guest or account B bleed.')
 print('PASS 390px: one chooser, original dates Jan-independent, prior/same-week weekday separation, read-only imports, copy to empty day as planned only, reload persistence, no overwrite, owner isolation, verified profile success and denial. Actual browser with mocked API.')
 browser.close()
srv.shutdown()
