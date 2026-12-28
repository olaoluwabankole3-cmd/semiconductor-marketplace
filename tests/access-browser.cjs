// Isolated UI regression test. Serve repository assets only; no real network or credentials.
const {chromium}=require('playwright-core'),bin=process.env.CHROMIUM_PATH?{args:[],executablePath:()=>process.env.CHROMIUM_PATH}:require('@sparticuz/chromium');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://access.invalid';
(async()=>{
 const browser=await chromium.launch({args:bin.args.filter(x=>x!=='--single-process'),executablePath:await bin.executablePath(),headless:true});
 try{
 for(const [width,height] of [[390,844],[1440,900],[320,568],[768,1024],[1024,768],[844,390]]){
  const page=await browser.newPage({colorScheme:'dark',viewport:{width,height},isMobile:width<861,hasTouch:width<861});
  const errors=[],googleRequests=[];let sent=0,signed=false,googleAuth=false;
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4500);
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/api/founder')return route.fulfill({json:{authenticated:false}});
   if(url.pathname==='/api/member'){
    const data=req.postDataJSON();
    if(data.action==='googleStart'){
     googleRequests.push(data);
     return route.fulfill({status:400,json:{message:'Mock Google request received.'}});
    }
    if(data.action==='sendCode'){sent++;return route.fulfill({json:{message:'Check your inbox.',retryAfter:30}});}
    if(data.action==='register'||data.action==='recover'){
     if(data.emailCode!=='12345678')return route.fulfill({status:400,json:{message:'Check the code.'}});
     signed=true;return route.fulfill({json:{signedIn:true,recovery:'EXAMPLE ONLY',mailboxVerified:true}});
    }
    if(data.action==='setup'&&signed&&['read','draft'].includes(data.op))return route.fulfill({json:{}});
    if(data.action==='state'&&signed)return route.fulfill({json:{uid:'test',profile:null,admin:false}});
    return route.fulfill({status:401,json:{emailCodes:true,googleAuth,message:data.action==='login'?'Check your details.':'Sign in to continue.'}});
   }
   const path='.'+url.pathname;
   return fs.existsSync(path)&&fs.statSync(path).isFile()?route.fulfill({path}):route.abort();
  });
  async function check(stage){
   await page.waitForSelector('.access-screen:visible');
   const issues=await page.evaluate(async()=>{
    await document.fonts.ready;
    const rects=[...document.querySelectorAll('.access-screen input,.access-screen button,.access-screen select')].map(e=>e.getBoundingClientRect()).filter(r=>r.width);
    return [document.documentElement.scrollWidth>innerWidth,rects.some(r=>r.left<0||r.right>innerWidth+1)];
   });
   assert.deepEqual(issues,[false,false],width+' '+stage+' overflow');assert.deepEqual(errors,[]);
   if(process.env.ACCESS_SHOTS==='yes'&&[390,1440].includes(width)&&['login','join','profile','founder'].includes(stage)){
    await page.screenshot({path:'qa-'+stage+'-'+width+'.png',fullPage:true});
   }
  }
  try{
   const go=path=>page.goto(origin+path),click=sel=>page.locator(sel).first().click();
   await go('/app/index.html');await check('login');
   assert.equal(await page.locator('.google-access').count(),0);
   googleAuth=true;
   async function checkGoogle(theme){
    await page.reload();await check(theme+' login with Google');
    const group=page.locator('form[data-action=login] + .google-access');
    assert.equal(await group.locator('p').innerText(),'or');
    assert.equal(await group.evaluate(el=>getComputedStyle(el).borderTopWidth),'0px');
    const consent=group.locator('input[name=accepted]');
    assert.ok(await consent.evaluate(el=>el.required && !el.checked && el.form.dataset.action==='googleStart'));
    assert.equal(await group.locator('a').getAttribute('href'),'/app/privacy.html');
    // Measure all elements in one frame while the card animates in.
    const [primary,notice,google]=await group.evaluate(el=>[
     el.previousElementSibling.querySelector('button.primary'),el.querySelector('.consent'),el.querySelector('button.primary')
    ].map(node=>node.getBoundingClientRect().toJSON()));
    assert.ok(primary.bottom<=notice.top && notice.bottom<=google.top);
    assert.ok(Math.abs(google.width-primary.width)<1 && Math.abs(google.left-primary.left)<1);
   }
   async function checkArt(theme){
    const art=await page.locator('body>header').evaluate(el=>{
     const photo=getComputedStyle(el,'::before');
     return [photo.backgroundImage,photo.maskImage,getComputedStyle(el).backgroundColor];
    });
    assert.ok(art[0].includes(theme==='light'?'sage-processor-light.webp':'sage-processor.webp'));
    assert.match(art[1],/linear-gradient/);
    assert.equal(art[2],'rgba(0, 0, 0, 0)');
   }
   await checkGoogle('dark');await checkArt('dark');
   await click('.entry-theme');await checkArt('light');await checkGoogle('light');await checkArt('light');
   assert.equal(await page.getAttribute('.entry-theme','aria-label'),'Use dark theme');
   await click('.entry-theme');assert.equal(await page.getAttribute('.entry-theme','aria-label'),'Use light theme');
   const banner=await page.locator('body>header').boundingBox();
   for(const [query,screen] of [['join','register'],['recover','recover']]){
    await go('/app/index.html?'+query+'=1');
    await page.waitForSelector('[data-screen='+screen+']');
    for(const theme of ['dark','light']){
     await checkArt(theme);await check(screen+' '+theme);
     assert.equal((await page.locator('body>header').boundingBox()).height,banner.height);
     await click('.entry-theme');
    }
    if(screen==='register'){
     const google=page.locator('form[data-action=register] + .google-access button.primary');
     const consent=page.locator('input[name=accepted]');
     assert.equal(await consent.count(),1);
     assert.ok(await consent.evaluate(el=>el.required && !el.checked));
     await google.click();
     assert.ok(await consent.evaluate(el=>el.matches(':invalid') && el===document.activeElement));
     assert.equal(googleRequests.length,0);
     await page.fill('[name=password]','mock password only');
     await consent.check();await google.click();
     await page.getByText('Mock Google request received.').waitFor();
     assert.deepEqual(googleRequests,[{action:'googleStart',accepted:true}]);
    }else assert.equal(await page.locator('.google-access').count(),0);
   }
   await click('.access-back');await check('back to login');
   for(const selector of ['[name=email]','#access-password']){
    const input=page.locator(selector);
    await input.focus();
    assert.equal(await input.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(12, 20, 17)','Focused fields must retain the dark theme');
   }
   await click('.reveal-password');assert.equal(await page.getAttribute('[name=password]','type'),'text');
   await page.fill('[name=email]','qa@example.invalid');await page.fill('[name=password]','sample only password');
   await click('form .primary');await page.getByText('Check your details.').waitFor();
   assert.equal(await page.getAttribute('[name=password]','type'),'password');
   await click('[data-action=recoverView]');await page.fill('[name=username]','qa@example.invalid');
   await page.selectOption('#recovery-method','private');assert.ok(await page.isVisible('[name=code]'));
   await page.selectOption('#recovery-method','email');assert.ok(!await page.isVisible('[name=code]'));await check('recover');
   await page.fill('[name=emailCode]','12345678');await page.fill('[name=password]','a mock replacement');await click('form .primary');await page.waitForSelector('#recovery');await check('reset');await checkArt('dark');
   signed=false;googleAuth=false;await go('/app/index.html#activate');await check('invitation');
   await click('[data-action=gate]');await click('[data-action=signup]');
   await page.fill('[name=username]','qa@example.invalid');await click('[data-action=sendCode]');
   await page.getByText('Check your inbox.').waitFor();assert.ok(await page.isDisabled('[data-action=sendCode]'));assert.equal(sent,1);await check('join');
   assert.match(await page.locator('.code-intro').innerText(),/If this email is new to SAGE/);
   await click('.signup-account-help [data-action=gate]');
   assert.equal(await page.inputValue('[name=email]'),'qa@example.invalid');
   await click('[data-action=signup]');await page.fill('[name=username]','qa@example.invalid');
   await click('.signup-account-help [data-action=recoverView]');
   assert.equal(await page.inputValue('[name=username]'),'qa@example.invalid');
   await page.waitForSelector('#recovery-method:visible');
   await click('[data-action=gate]');await click('[data-action=signup]');
   await page.fill('[name=username]','qa@example.invalid');await click('[data-action=sendCode]');
   await page.waitForSelector('.code-step');assert.equal(sent,2);
   await page.fill('[name=emailCode]','4829');assert.ok(await page.isVisible('.code-step .otp-slots'));
   assert.equal(await page.locator('.otp-slots').textContent(),'4829');
   await page.locator('[name=emailCode]').press('Backspace');assert.equal(await page.locator('.otp-slots').textContent(),'482');
   await page.locator('[name=emailCode]').evaluate(el=>{const t=new DataTransfer();t.setData('text/plain','0012 3456');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,bubbles:true,cancelable:true}))})
   assert.equal(await page.inputValue('[name=emailCode]'),'00123456');assert.equal(await page.locator('.otp-slots').textContent(),'00123456');
   assert.ok(await page.isVisible('#access-password'));
   await page.fill('[name=emailCode]','12345678');await page.fill('[name=password]','a sample passphrase');await page.check('[name=accepted]');await click('form .primary');
   await page.waitForSelector('#recovery');await check('save');await checkArt('dark');
   await page.check('.access-save input');await click('form .primary');await page.waitForSelector('[data-journey="1"]');
   await page.fill('[name=first]','Test');await page.fill('[name=last]','Member');await page.fill('[name=handle]','test_member');await click('form .primary');
   await click('label:has(input[value="Verification engineer"])');await click('form .primary');
   await click('[data-id=offer]');await click('form .primary');
   await page.waitForSelector('[name=skills]');await check('profile');
   await click('[data-action=setupTopic]');assert.ok(await page.inputValue('[name=skills]'));
   await go('/founder/index.html');await check('founder');
   console.log('ACCESS PASS',width,height);
  }finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
