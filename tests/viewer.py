from playwright.sync_api import sync_playwright
import json,time
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':320,'height':650})
 page.on('pageerror',lambda e: print(e))
 page.set_default_timeout(6000)
 page.add_init_script('localStorage.setItem("sb-test-auth-token",'+json.dumps(json.dumps(dict(access_token='test',refresh_token='test',expires_at=int(time.time())+6000,user=dict(id='test'))))+')')
 items=[]
 def rpc(r):
  d=r.request.post_data_json
  if d['action']=='add': items.append(dict(d['item'],id='1',status='new',note='',updated='2026-10-10',history=[]))
  if d['action']=='edit':items[0].update(d['item'])
  r.fulfill(json=dict(manager=False,viewer=True,items=items))
 page.route('**/rpc/personal_board*',rpc)
 page.goto('http://localhost:3000/tasks')
 page.get_by_label('کار جدید').fill('هماهنگی جلسه')
 page.get_by_role('button',name='ثبت',exact=True).click()
 page.get_by_text('هماهنگی جلسه',exact=True).wait_for()
 assert not page.locator('select,textarea,dialog').count()
 items[0].update(note='جلسه برای شنبه هماهنگ شد.',status='done')
 page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
 page.get_by_text(items[0]['note']).wait_for()
 for w in (320,390,800):
  page.set_viewport_size(dict(width=w,height=760))
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),w
  print('PASS',w)
