import os, sys, time, json, base64, threading, subprocess, re
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
dist=Path(sys.argv[1]).resolve()
fixture_path=Path(sys.argv[2]).resolve()
provider_bridge=Path(__file__).with_name('coach-import-provider-boundary.cjs').resolve()
now=int(time.time())
ids={'a':'11111111-1111-4111-8111-111111111111','b':'22222222-2222-4222-8222-222222222222'}
def enc(x):return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
users={k:{'id':i,'email':k+'@example.invalid','role':'authenticated','aud':'authenticated','app_metadata':{},'user_metadata':{},'created_at':'2026-01-01T00:00:00Z'} for k,i in ids.items()}
jwt={k:enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':u['id'],'aud':'authenticated','exp':now+3600})+'.dGVzdA' for k,u in users.items()}
state={'a':False,'b':False}; seen=[]; release_a=threading.Event(); started_a=threading.Event()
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
  if p=='/api/food-data':
   body=self.body()
   product={'fdcId':11,'brand':'Fictional Label','description':'Example Yogurt','barcode':'123456789012','market':'US','published':'2026-01-01'}
   if body.get('action')=='search':return self.write_json({'products':[product]})
   return self.write_json({'label':{**product,'serving':'150 g','nutrients':{'calories':140,'protein':11,'carbohydrates':18,'fat':2.5}}})
  if p.startswith('/rest/v1/'):return self.write_json([])
  if p!='/api/owner-coach':return self.write_json({},404)
  who=self.fixture()
  if not who or not state[who]:return self.write_json({'error':'consent_required'},403)
  data=self.body()
  answer=json.loads(subprocess.check_output(['node',str(provider_bridge)],input=json.dumps({'subject':ids[who],'allowed':state[who],'body':data}),text=True))
  seen.append((who,data,answer['capture']))
  return self.write_json(answer['result']['body'],answer['result']['status'])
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
 def signin(who):
  p.goto(base+'/sign-in');p.get_by_placeholder('you@example.com').fill(who+'@example.invalid')
  p.get_by_placeholder('At least 8 characters').fill('fictional-local-only')
  p.get_by_text('Sign in to PulsePilot',exact=True).click();p.get_by_role('button',name='Open AI coach').wait_for(timeout=10000)
 def ask(reply):
  p.get_by_role('button',name='Open AI coach').click()
  p.get_by_role('button',name='Enable AI coach').click()
  p.get_by_label('Your coach question').fill('How many completed sets were imported?')
  p.get_by_role('button',name='Ask coach').click()
  p.get_by_text(reply,exact=True).wait_for(timeout=14000)
  p.get_by_role('button',name='Turn off AI coach').click()
  expect(p.get_by_role('button',name='Enable AI coach')).to_be_visible()
  p.get_by_role('button',name='Close AI coach').click()
 signin('a')
 p.get_by_role('tab',name='Today',exact=True).wait_for()
 assert p.get_by_role('tab',name='Diary',exact=True).is_visible()
 assert p.get_by_role('tab',name='Training',exact=True).is_visible()
 assert p.get_by_role('tab',name='Progress',exact=True).is_visible()
 center=p.get_by_role('button',name='Open AI coach',exact=True)
 expect(center).to_have_count(1)
 box=center.bounding_box()
 assert box and abs(box['x']+box['width']/2-195)<=4 and box['y']>650

 assert not p.get_by_text('Demo baseline until Garmin sync',exact=True).is_visible()
 assert not p.get_by_text('7.7h sleep',exact=True).is_visible()
 expect(p.get_by_role('button',name='Quick add',exact=True)).to_have_count(0)
 p.get_by_role('tab',name='Diary',exact=True).click()
 p.get_by_role('textbox',name='Food name',exact=True).wait_for()
 p.get_by_role('button',name='Find packaged food',exact=True).click()
 p.get_by_role('textbox',name='Packaged food or brand').fill('Example Yogurt')
 p.get_by_role('button',name='Search USDA labels',exact=True).click()
 p.get_by_role('button',name=re.compile('Example Yogurt')).click()
 p.get_by_role('textbox',name='Label servings eaten').fill('1.5')
 p.get_by_role('button',name='Use label amounts in diary form',exact=True).click()
 expect(p.get_by_role('textbox',name='Food name',exact=True)).to_have_value(re.compile('Fictional Label.*Example Yogurt'))
 expect(p.get_by_role('textbox',name='Food calories (kcal)',exact=True)).to_have_value('210')
 assert p.evaluate('document.documentElement.scrollWidth <= 390')
 p.get_by_role('tab',name='Training',exact=True).click()
 p.get_by_role('button',name='Add Exercise',exact=True).click()
 p.get_by_text('All Exercises',exact=True).wait_for()
 assert p.get_by_role('button',name='Open AI coach',exact=True).is_visible()
 p.get_by_role('tab',name='Progress',exact=True).click()
 p.get_by_text('Garmin not connected',exact=False).first.wait_for()
 assert not p.get_by_text('Latest Garmin reading:',exact=False).is_visible()
 p.get_by_role('button',name='Account menu',exact=True).click();p.get_by_role('button',name='Settings',exact=True).click()
 p.get_by_role('button',name='Open check-ins',exact=True).click()
 p.wait_for_url('**/check-ins')
 p.get_by_role('button',name='Account menu',exact=True).click();p.get_by_role('button',name='Settings',exact=True).click()
 expect(p.get_by_role('heading',name='Apps & Devices')).to_be_visible()
 expect(p.get_by_role('button',name='Garmin Connect',exact=True)).to_have_count(0)
 p.get_by_role('button',name='Connect a device',exact=True).click()
 p.get_by_role('button',name='Garmin Connect',exact=True).click()
 expect(p.get_by_text('Not connected · Live sync unavailable',exact=True)).to_be_visible()
 expect(p.get_by_text('Save sync request',exact=True)).to_have_count(0)
 p.get_by_text('Close',exact=True).click()
 upload=p.get_by_label('Choose workout history file')
 upload.set_input_files(str(fixture_path))
 p.get_by_role('button',name='Import native backup to original dates').click(timeout=18000)
 p.get_by_text('Imported 4 native backup sets on their original dates.',exact=True).wait_for(timeout=12000)
 p.reload();p.get_by_label('Choose workout history file').set_input_files(str(fixture_path))
 p.get_by_role('button',name='Import native backup to original dates').click(timeout=18000)
 p.get_by_text('This native backup was already imported. No changes made.',exact=True).wait_for()
 p.get_by_role('tab',name='Training',exact=True).click()
 p.get_by_role('button',name='Workout options',exact=True).click()
 p.get_by_role('button',name='Imported backup history',exact=True).click()
 p.get_by_role('heading',name='Imported workout backup history').wait_for()
 p.get_by_text('2 native sets on this date',exact=True).wait_for()
 p.get_by_role('button',name='Back to training',exact=True).click()
 p.get_by_role('button',name='Account menu',exact=True).click();p.get_by_role('button',name='Settings',exact=True).click()
 ask('Fictional provider saw 2 completed imported sets.')
 p.get_by_role('button',name='Account menu',exact=True).click()
 p.get_by_role('button',name='Account',exact=True).click()
 p.get_by_text('Sign out',exact=True).click()
 p.get_by_placeholder("you@example.com").wait_for(timeout=10000)
 signin('b')
 ask('Fictional provider saw no imported workout history.')
 assert len(seen)==2 and seen[0][0]=='a' and seen[1][0]=='b'
 first=seen[0][2][0]; second=seen[1][2][0]
 assert first['imported']['total_completed_sets']==2 and first['imported']['strength_sets']==1 and first['imported']['timed_sets']==1
 assert sum(x['reported_reps'] or 0 for x in first['imported']['latest_days'])==8
 assert 'imported' not in second and second['coverage']=='no_logged_days'
 serialized=json.dumps(seen)
 for forbidden in ['Fictional Press','Fictional Run','Fictional set note','Fictional date note',str(fixture_path),ids['a'],ids['b']]:
  assert forbidden not in serialized
 assert p.evaluate("localStorage.getItem('pulsepilot.fitnotes-native.v1.guest')") is None
 assert state=={'a':False,'b':False}
 p.goto(base+'/guest-settings')
 p.get_by_role('button',name='Use light theme',exact=True).click()
 expect(p.get_by_role('button',name='Use dark theme',exact=True)).to_be_visible()
 assert p.get_by_role('button',name='Open AI coach',exact=True).count()==0
 p.get_by_label('Choose workout history file',exact=True).set_input_files(str(fixture_path))
 p.get_by_role('button',name='Import native backup to original dates').wait_for(timeout=15000)
 expect(p.get_by_text(re.compile('4 sets across 2 original dates'))).to_be_visible()
 assert p.evaluate('document.documentElement.scrollWidth <= 390')
 print('PASS 390px: shared-style signed-in tabs, center Coach, USDA serving math, missing Garmin data and account settings, preserved coach and backup.')
 print('PASS 390px: app imported fictional backup, kept no duplicate, sent 2 completed verified sets, excluded raw data, isolated second account, and revoked consent. Provider mocked.')
 browser.close()
srv.shutdown()
