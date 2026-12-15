import os, sys, time, json, base64, threading
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect
dist=Path(sys.argv[1]).resolve()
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
  if p in ('/sign-in','/today','/settings','/guest','/guest-settings'):self.path=p+'.html'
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
  data=self.body();seen.append((who,data))
  if who=='a':
   started_a.set();release_a.wait(12)
   return self.write_json({'reply':'A isolated fictional sum 8'})
  return self.write_json({'reply':'B isolated fictional sum 29'})
 def do_PUT(self):
  if self.method()!='/api/owner-coach' or not self.fixture():return self.write_json({},401)
  body=self.body()
  if set(body)!= {'allow','version'} or body['version']!='coach-owner-v1':return self.write_json({},400)
  state[self.fixture()]=body['allow']
  return self.write_json({'enabled':body['allow']})
srv=ThreadingHTTPServer(('127.0.0.1',19388),Handler)
threading.Thread(target=srv.serve_forever,daemon=True).start()
base='http://127.0.0.1:19388'
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox'])
 ctx=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,device_scale_factor=2)
 p=ctx.new_page()
 p.goto(base+'/guest');p.get_by_role('button',name='Account menu').wait_for()
 assert p.get_by_role('button',name='Open AI coach').count()==0
 p.get_by_role('button',name='Account menu').click();p.get_by_role('button',name='Sign in',exact=True).click()
 def signin(page,w):
  page.get_by_placeholder('you@example.com').fill(w+'@example.invalid');page.get_by_placeholder('At least 8 characters').fill('fictional-local-only')
  page.get_by_text('Sign in to PulsePilot',exact=True).click()
  page.get_by_role('button',name='Open AI coach').wait_for(timeout=12000)
 signin(p,'a')
 p.get_by_role('button',name='Open AI coach').click()
 expect(p.get_by_text('Enable AI coach',exact=True)).to_be_visible()
 assert p.get_by_label('Your coach question').count()==0
 p.get_by_role('button',name='Enable AI coach').click()
 p.get_by_label('Your coach question').fill('How many fictional reps?')
 p.get_by_role('button',name='Ask coach').click()
 expect(p.get_by_text('Working…',exact=True)).to_be_visible()
 assert started_a.wait(3),'first fictional request did not start'
 tab=ctx.new_page();tab.goto(base+'/settings?section=account');tab.get_by_text('Sign out',exact=True).click()
 signin(tab,'b')
 p.get_by_role('button',name='Open AI coach').wait_for();release_a.set()
 assert not p.get_by_text('A isolated fictional sum 8',exact=True).is_visible()
 p.get_by_role('button',name='Open AI coach').click()
 p.get_by_role('button',name='Enable AI coach').click();p.get_by_label('Your coach question').fill('Fictional B nutrition summary?')
 p.get_by_role('radio',name='Nutrition').click();p.get_by_role('button',name='Ask coach').click()
 p.get_by_text('B isolated fictional sum 29',exact=True).wait_for()
 p.get_by_role('button',name='Turn off AI coach').click()
 expect(p.get_by_role('button',name='Enable AI coach')).to_be_visible()
 assert not state['b'] and not p.get_by_text('A isolated fictional sum 8',exact=True).is_visible()
 assert seen==[('a',{'message':'How many fictional reps?','topic':'training'}),('b',{'message':'Fictional B nutrition summary?','topic':'nutrition'})],seen
 assert p.evaluate('document.documentElement.scrollWidth<=390')
 print('PASS 390px: coach opens for synthetic signed-in users, requires versioned activation, account swap discards late reply, second user never sees first reply, revocation disables questions and guest stays unchanged')
 b.close()
srv.shutdown()
