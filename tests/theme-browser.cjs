// Run from the repository root. Every request uses local assets or the sample workspace.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright-core');
const origin='https://theme.invalid';

async function verify(browser,width,height){
 const context=await browser.newContext({viewport:{width,height},isMobile:width<=700,hasTouch:width<=700,colorScheme:'light',serviceWorkers:'block'});
 const sample={};
 require('node:vm').runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window:sample});
 const simulate=sample.sampleWorkspace;
 const errors=[];
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/api/member'){
   const data=req.postDataJSON();
   if(data.action==='inboxStatus')return route.fulfill({json:{dmUnread:0}});
   if(data.action==='requests')return route.fulfill({json:{items:[]}});
   if(data.action==='editorial')return route.fulfill({json:{items:[]}});
   return route.fulfill({json:await simulate(data.action,data)||{}});
  }
  if(url.pathname==='/api/wire')return route.fulfill({json:{items:[]}});
  const path=url.pathname==='/app/'?'./app/index.html':'.'+url.pathname;
  return fs.existsSync(path)&&fs.statSync(path).isFile()?route.fulfill({path}):route.abort();
 });
 const p=await context.newPage(),settings=await context.newPage();
 context.setDefaultTimeout(10000);
 for(const tab of [p,settings])tab.on('pageerror',e=>errors.push(e.message));
 const click=selector=>p.locator(selector).first().click();
 const color=(selector,pseudo=null,prop='backgroundColor')=>p.locator(selector).first().evaluate((e,[ps,k])=>getComputedStyle(e,ps)[k],[pseudo,prop]);
 async function check(dark,selectors){
  const result=await p.evaluate(({dark,selectors})=>{
   const failures=[];
   const lum=rgb=>rgb.match(/[\d.]+/g).slice(0,3).reduce((s,v,i)=>{
    const n=Number(v)/255;
    return s+[.2126,.7152,.0722][i]*(n<=.04045?n/12.92:((n+.055)/1.055)**2.4);
   },0);
   for(const selector of selectors){
    const e=document.querySelector(selector);
    if(!e||!e.getClientRects().length){failures.push(selector+' missing');continue;}
    let node=e,bg;
    while(node){
     bg=getComputedStyle(node).backgroundColor;
     if(bg!=='rgba(0, 0, 0, 0)')break;
     node=node.parentElement;
    }
    const a=lum(getComputedStyle(e).color),b=lum(bg);
    const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    if((b<.35)!==dark||ratio<4.5)failures.push(selector+' '+bg+' contrast '+ratio.toFixed(2));
   }
   const dialog=document.querySelector('dialog[open]');
   if(document.documentElement.scrollWidth>innerWidth||dialog&&dialog.scrollWidth>dialog.clientWidth+1)failures.push('overflow');
   return failures;
  },{dark,selectors});
  assert.deepEqual(result,[],width+' '+(dark?'dark':'light')+' '+result.join(', '));
 }
 try{
  await settings.goto(origin+'/app/?settings=1');
  const theme=value=>settings.locator('.pref-option:has(input[value='+value+'])').click();
  await theme('dark');
  await p.goto(origin+'/app/');
  await click('nav [data-id=Inbox]');
  await click('.channels [data-action=dmList]');
  await p.waitForSelector('.chat-find');
  await check(true,['.grid article h3','.chat-find input']);
  await simulate('direct',{mode:'send',id:'rio',message:'Review the test plan?'});
  await click('.channels [data-action=dmList]');
  await p.waitForSelector('.dm-row');
  await check(true,['.msg-copy b','.msg-copy .dm-text','.msg-meta time']);
  await click('.dm-row button');
  const composer='form[data-action=dmSend] textarea';
  await p.fill(composer,'Unsent draft');
  const surfaces=['.dm-head b','.messages.direct-log','.chat-day','.bubble.mine p','.bubble:not(.mine) p','.bubble.mine time','form[data-action=dmSend]',composer];
  if(width>=940)surfaces.push('.chat-rail .msg-copy b');
  await check(true,surfaces);
  assert.notEqual(await color('.bubble.mine'),await color('.bubble:not(.mine)'));
  assert.equal(await color('#dismiss','::before','borderLeftColor'),'rgb(170, 241, 191)');
  assert.equal(await color('form[data-action=dmSend] button.primary','::after'),await color('form[data-action=dmSend] button.primary',null,'color'));
  await click('.dm-menu summary');await p.waitForSelector('.dm-menu[open] button');
  await check(true,['.dm-menu button[data-action=dmBlock]','.dm-menu button[data-action=dmReport]']);
  await theme('light');
  await p.waitForSelector('html.entry-light');
  await check(false,[...surfaces,'.dm-menu button']);
  await theme('dark');
  await p.waitForSelector('html.sage-dark');
  await check(true,surfaces);
  assert.equal(await p.inputValue(composer),'Unsent draft');
  await click('#dismiss');
  await click('.channels [data-action=listings]');
  await click('[data-action=thread]');
  await p.waitForSelector('dialog[open] form[data-action=message] textarea');
  await check(true,['dialog[open] .terms strong','.bubble p','form[data-action=message] textarea']);
  await click('#dismiss');
  await click('[data-action=updates]:visible');
  await p.waitForSelector('.notice-center');
  await check(true,['.notice-center .feedtools button:not(.selected)','.notice-center .notice-body strong']);
  await p.goto(origin+'/app/privacy.html');
  await check(true,['.panel h1','.panel p','.panel p a']);
  await theme('system');
  await p.waitForSelector('html.entry-light');
  await check(false,['.panel h1','.panel p','.panel p a']);
  assert.deepEqual(errors,[]);
  console.log('THEME PASS',width,height);
 }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true});
 try{for(const [width,height] of [[390,844],[1440,900],[320,568],[768,1024]])await verify(browser,width,height);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
