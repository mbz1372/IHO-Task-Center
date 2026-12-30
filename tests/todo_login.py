from playwright.sync_api import sync_playwright
import json,time
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':320,'height':650})
 page.on('pageerror',lambda e: print(e))
 page.set_default_timeout(6000)
 u=dict(id='test',email='owner@example.com')
 def auth(r):
  assert r.request.post_data_json['email']==u['email']
  r.fulfill(json=dict(access_token='test',refresh_token='test',expires_in=3600,token_type='bearer',user=u))
 page.route('**/auth/v1/token*',auth)
 page.route('**/auth/v1/user*',lambda r:r.fulfill(json=u))
 page.route('**/rpc/simple_todo*',lambda r:r.fulfill(json=dict(writer=True,items=[])))
 page.goto('http://localhost:3199/todo')
 page.get_by_label('ایمیل').fill(u['email'])
 page.get_by_label('رمز عبور').fill('dummy-value-only')
 page.get_by_role('button',name='ورود',exact=True).click()
 page.get_by_text('تنظیم رمز',exact=True).click()
 page.locator('[name=password]').fill('dummy-new-secret')
 page.locator('[name=confirm]').fill('dummy-new-secret')
 page.get_by_text('ذخیره رمز').click()
 page.get_by_text('رمز ذخیره شد.',exact=False).wait_for()
 print('PASS')
