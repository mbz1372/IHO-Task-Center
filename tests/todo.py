from playwright.sync_api import sync_playwright
import json,time
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':320,'height':650})
 page.on('pageerror',lambda e: print(e))
 page.set_default_timeout(6000)
 page.add_init_script('localStorage.setItem("sb-test-auth-token",'+json.dumps(json.dumps(dict(access_token='test',refresh_token='test',expires_at=int(time.time())+6000,user=dict(id='test'))))+')')
 items=[]
 writer=True
 def rpc(r):
  change=r.request.post_data_json.get("change")
  if change:items[:]=[dict(change,id="1",updated="2026-10-10T10:00:00Z")]
  r.fulfill(json=dict(writer=writer,items=items))
 page.route('**/rpc/simple_todo*',rpc)
 page.goto('http://localhost:3199/todo')
 page.get_by_text('کار جدید').click()
 page.get_by_label('عنوان کار').fill('گزارش فروش')
 page.get_by_text('ذخیره').click()
 page.get_by_role('button',name='ویرایش گزارش فروش').click()
 page.get_by_label('آخرین خبر').fill('ارسال شد')
 page.locator('input[type=checkbox]').check()
 page.get_by_text('ذخیره').click()
 page.get_by_text('ارسال شد').wait_for()
 writer=False
 page.reload()
 page.get_by_text('ارسال شد').wait_for()
 assert not page.locator('form,li button,.actions').count()
 for w in [320,390,800]:
  page.set_viewport_size(dict(width=w,height=760))
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('PASS')
