from playwright.sync_api import sync_playwright
import json,time
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 page=b.new_page(viewport={'width':320,'height':650})
 page.on('pageerror',lambda e: print(e))
 page.set_default_timeout(6000)
 page.route('**/rpc/todo_login',lambda r:r.fulfill(json='test-ticket'))
 page.route('**/rpc/todo_session',lambda r:r.fulfill(json=dict(writer=True,items=[])))
 page.context.grant_permissions(['clipboard-read','clipboard-write'])
 page.goto('http://localhost:3199/todo#invite='+'a'*64)
 page.get_by_label('ایمیل').fill('test@example.com')
 page.get_by_label('رمز عبور').fill('test@example.com')
 page.get_by_role('button',name='ورود',exact=True).click()
 page.get_by_text('کپی لینک').click()
 page.get_by_text('کپی شد').wait_for()
 assert page.evaluate('navigator.clipboard.readText()')=='http://localhost:3199/todo'
 page.get_by_label('خروج').click()
 page.get_by_text('ورود خصوصی به کارها').wait_for()
 print('PASS')
