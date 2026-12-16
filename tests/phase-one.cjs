// Run with playwright-core and @sparticuz/chromium in a disposable test build.
// Intercept every browser request. No external data, accounts or real signups.
const {chromium}=require('playwright-core');
const bin=require('@sparticuz/chromium');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://test.invalid';
(async()=>{
 const browser=await chromium.launch({args:bin.args,executablePath:await bin.executablePath(),headless:true});
 try{
 for(const width of [320,375,390,700,768,1024,1366]){
  const page=await browser.newPage({viewport:{width,height:815},isMobile:width<=700,hasTouch:width<=700});
  const errors=[];
  page.setDefaultTimeout(2800);
  page.on('pageerror',e=>errors.push(e.message));
  let user=null;
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/member'){
      const b=route.request().postDataJSON();
      if(b.action==='state'&&!user)return route.fulfill({status:401,json:{message:'Sign in to continue.'}});
      if(b.action==='login')user={uid:'me',admin:true};
      if(b.action==='profile')user.profile=b;
      return route.fulfill({json:b.action==='state'?user:b.action==='browse'?{rows:[],counts:{unread:3}}:{}});
    }
    const path='.'+url.pathname;
    if(!fs.existsSync(path))return route.fulfill({status:404,body:''});
    return route.fulfill({path});
  });
  const check=async stage=>{
    const bounds=await page.evaluate(async()=>{await document.fonts.ready;return [innerWidth,document.documentElement.scrollWidth,...Array.from(document.querySelectorAll('dialog[open]')).map(d=>d.scrollWidth-d.clientWidth)]});
    assert.ok(bounds[0]===width&&bounds[1]<=width&&!(bounds[2]>1),width+' '+stage+' '+bounds);
    assert.deepEqual(errors,[]);
  };
  const click=s=>page.locator(s).first().click();
  const open=async name=>{
    if(width<=700&&!['Home','Network','Inbox','Profile'].includes(name)){
      await click('nav .all-menu');await click('dialog [data-id="'+name+'"]');
    }else await click('nav [data-id="'+name+'"]');
    await page.waitForSelector('nav [aria-current=page][data-id="'+name+'"]',{state:'attached'});
    await check(name);
  };
  try{
   await page.goto(origin+'/app/index.html');
   await page.waitForSelector('[name=email]');await check('sign in');
   await click('[data-action=signup]');await check('join');
   await click('[data-action=gate]');
   await page.fill('[name=email]','qa@example.org');await page.fill('[name=password]','sample-only-test');
   await click('form button.primary');await page.waitForSelector('[name=skills]');
   await check('onboarding');await page.fill('[name=name]','QA Member');
   await page.fill('[name=headline]','Verification engineer');await click('[data-action=skill]');
   await click('form button.primary');await click('#view [data-id=Home]');
   await page.waitForSelector('.home');await check('home');
   await open('Profile');await click('[data-action=edit]');await check('preview');
   await page.fill('dialog [name=name]','New name');assert.equal(await page.textContent('#preview-name'),'New name');
   await click('#dismiss');await page.goto(origin+'/tour/index.html');
   await page.waitForSelector('.home');await check('tour');
   for(const name of ['Network','Companies','Marketplace','Industry','Careers','Academy','Saved','Profile','Inbox'])await open(name);
   await click('[data-action=thread]');await page.fill('dialog textarea','Draft text');
   await click('#dismiss');await click('[data-action=thread]');
   assert.equal(await page.inputValue('dialog textarea'),'Draft text');await check('thread');
   console.log('PASS SAGE width '+width);
  }catch(e){console.error('FAIL SAGE width '+width,errors,e.message.slice(0,300));process.exitCode=1;}
  await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1;});
