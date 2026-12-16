"""Run with a local static server on port 8090. Mock member API only."""
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    for width in (320,375,768,1366):
        page=browser.new_page(viewport={'width':width,'height':850})
        page.set_default_timeout(3000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        state={}
        rows=[]
        def handle(route):
            b=route.request.post_data_json
            a=b['action']
            result={}
            if a=='login':state.update(uid='u',admin=True)
            if a=='state':
                if not state:return route.fulfill(status=401,json={'message':'Sign in to continue.'})
                result=state
            if a=='profile':state['profile']=b
            if a=='publish':rows.append(dict(b,profiles=state['profile'],id='p',owner='u',created_at='2026-12-01'))
            if a=='browse':result={'rows':rows if b['view']=='Marketplace' else []}
            route.fulfill(json=result)
        page.route('**/api/member',handle)
        page.goto('http://127.0.0.1:8090/app/')
        def check():
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert not errors,errors
        def fill(k,v):page.locator('[name='+k+']').fill(v)
        fill('email','test@example.invalid')
        fill('password','mocktestonly')
        check()
        page.click('form button:not([type])')
        fill('name','Test Member')
        fill('headline','Verification engineer')
        fill('skills','UVM, RTL')
        page.click('form button:not([type])')
        page.click('#view button[data-id=Home]')
        for name in ['Home','Network','Companies','Saved','Profile','Academy','Industry','Careers','Inbox','Marketplace']:
            if width<=700 and name not in ('Home','Network','Inbox','Profile'):
                page.click('nav .all-menu')
                page.click('dialog [data-id='+name+']')
            else:
                page.click('nav [data-id='+name+']')
            page.wait_for_selector('nav .active[data-id='+name+']',state='attached')
            check()
        page.click('.hero [data-action=create]')
        fill('title','Verification project')
        fill('details','<img onerror=alert(1)> synthetic')
        page.click('dialog form button.primary')
        page.wait_for_selector('article h3:text("Verification project")')
        assert not page.locator('article img').count()
        check()
        print(width,'passed')
        page.close()
    browser.close()
