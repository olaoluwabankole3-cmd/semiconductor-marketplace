// Local browser coverage. Never contact the production backend or submit real forms.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const origin = 'https://appearance.invalid';
const engine = process.env.ENGINE || 'chromium';
const out = process.env.AUDIT_DIR;
const routes = require('node:child_process').execSync("git ls-files '*.html'",{encoding:'utf8'}).trim().split('\n');
const failures = [];

async function run(browser,width,height,theme) {
 const mobile = width < 701;
 const page = await browser.newPage({viewport:{width,height},colorScheme:theme,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce'});
 const prefix = [engine,width,theme].join('-');
 if(out)fs.writeFileSync(out+'/'+prefix+'.jsonl','');
 const sample = {};
 require('node:vm').runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window:sample});
 let admin=false,step='',count=0;
 const fail = msg => failures.push([prefix,step,msg].join(' '));
 page.on('pageerror',e=>fail(e.message));
 page.setDefaultTimeout(15000);
 await page.route('**/*', async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname.startsWith('/api/')){
   const data=req.postDataJSON()||{};
   let json={items:[]};
   if(url.pathname==='/api/member'){
    const room={id:'test',task:'alarm',active:true,title:'Reset check',owner:'self',author:'Ada',head:1,revision:1,summary:'Review logic',created:new Date().toISOString(),gates:[['NOT','B'],['AND','A','G1']],notes:[],people:[{id:"self",name:"Ada"}]};
    const fixtures={
     engage:{counts:Object.fromEntries((data.subjects||[data.subject]).map(subject=>[subject,{comments:1,reposts:0,likes:2}])),
      comments:[{id:'comment',name:'Ada',created_at:new Date().toISOString(),message:'Thanks for the update.'}]},inboxStatus:{dmUnread:0},setup:{handle:'sample'},
     plan:{status:'free',reviewed:true},organization:{company:{name:'SAGE sample',reviewed:true},members:[],teams:[],projects:[]},
     design:{rooms:[room],...room},intelligence:{progress:{solved:[]},evidence:[],people:[],picks:[]},
     explorer:{items:[]},passport:{items:[],name:'Ada'},arena:{rounds:[],eligible:true,solved:[],ranked:[],open:[],task:'alarm',total:0},
     reputation:{name:'Ada',title:'Sensor interface',skills:[{skill:'RTL',peers:2}],events:[],people:[],reviews:[],canReview:true,version:1},
    };
    if(Object.hasOwn(fixtures,data.action))json=fixtures[data.action];
    else if(!['editorial','requests'].includes(data.action))json=await sample.sampleWorkspace(data.action,data).catch(e=>{fail(data.action+' '+e.message);return {items:[]};})||{};
   }else if(url.pathname==='/api/wire'&&url.searchParams.has('pulse')){
    json={items:['News','Research','Video','Video'].map((kind,i)=>({
     title:['New wafer facility','Testing memory controllers','A guide to verification','Timing constraints'][i],
     source:'Sample publisher',topic:'Design',kind,url:origin+'/sample/'+i,date:new Date().toISOString(),short:i===3
    }))};
   }else if(url.pathname==='/api/founder'){
    json={authenticated:admin,records:[],items:[],members:[],tickets:[],rows:[],summary:[],cohort:true};
    const now=new Date().toISOString();
    if(data.action==='counts')json={Members:3};
    if(data.action==='betaMetrics')json={registered:3,newMembers:1,profiles:3,active:2,returning:1,openHelp:1,blocked:0,partial:0,completed:1,asof:now};
    if(data.action==='study')json={results:[{outcome:'Completed',ease:4,track:'Hire',device:'Mobile'}],capacity:10,accepting:false};
    if(data.action==='members')json.members=[{email:'sample@example.invalid',granted_at:now}];
    if(data.action==='tickets')json.items=[{topic:'Feedback',case_member:'Sample',message:'Can I add a skill?',status:'Open',created_at:now}];
   }
   return route.fulfill({json});
  }
  const file='.'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
  return fs.existsSync(file)&&fs.statSync(file).isFile()?route.fulfill({path:file}):route.abort();
 });
 async function scan(name) {
  step=name;count++;
  // The workspace arranges icon buttons and profile menus on the next frame.
  if(['app-index','tour-index','Network-person-rio','tab-Profile','Home-feed-news'].includes(name)){
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  }
  await page.evaluate(async()=>{
   await document.fonts.ready;
   for(const a of document.getAnimations())if(a.effect.getTiming().iterations!==Infinity)try{a.finish();}catch{}
  });
  const result=await page.evaluate(()=>{
   const dialog=document.querySelector('dialog[open]');
   const overflow=document.documentElement.scrollWidth>innerWidth+1||!!dialog&&dialog.scrollWidth>dialog.clientWidth+2;
   const tag=e=>e.localName+(e.id?'#'+e.id:'')+(e.classList.length?'.'+[...e.classList].join('.'):'')+(e.dataset.action?'@'+e.dataset.action:'');
   const channels=c=>(c.match(/[.\d]+/g)||[]).map(Number);
   const lum=c=>c.slice(0,3).reduce((s,n,i)=>s+[.2126,.7152,.0722][i]*(n<10.32?n/3294.6:((n/255+.055)/1.055)**2.4),0);
   const over=(c,b)=>c.slice(0,3).map((n,i)=>n*(c[3]??1)+b[i]*(1-(c[3]??1)));
   const cache=new Map();
   function background(e){
    if(!e)return [255,255,255];
    if(!cache.has(e)){
     const bg=channels(getComputedStyle(e).backgroundColor);
     cache.set(e,bg[3]<1?over(bg,background(e.parentElement)):bg);
    }
    return cache.get(e);
   }
   const issues=new Set();
   if(!dialog){
    const rows=[...document.querySelectorAll('.profile-head .section-actions button')].map(e=>e.getBoundingClientRect().top);
    if(innerWidth>860&&rows.length&&Math.max(...rows)-Math.min(...rows)>4)issues.add('profile buttons not on one row');
    for(const button of document.querySelectorAll('.profile-head .section-actions button')){
     const frame=button.closest('.profile-head').getBoundingClientRect(),rect=button.getBoundingClientRect();
     if(rect.width&&(rect.right>frame.right+1||rect.left<frame.left-1||rect.bottom>frame.bottom+1||rect.height>90)){
      issues.add('clipped profile button '+button.dataset.action);
     }
    }
   }
   for(const e of (dialog||document.body).querySelectorAll('*')){
    if(!(e instanceof HTMLElement)||!e.getClientRects().length||e.closest('[hidden],.pref-display')||getComputedStyle(e).visibility!=='visible')continue;
    const st=getComputedStyle(e),bg=background(e);
    const id=tag(e.parentElement)+'>'+tag(e);
    const own=channels(st.backgroundColor);
    if(document.documentElement.matches('.sage-dark')&&own[3]!==0&&lum(own)>.55&&e.offsetWidth>40&&e.offsetHeight>15&&!e.matches('button,a,.primary,[aria-pressed=true]'))issues.add('bright '+id);
    const placeholder=e.matches('input:placeholder-shown,textarea:placeholder-shown');
    if(![...e.childNodes].some(c=>c.nodeType===3&&c.nodeValue.trim())&&!e.matches('select')&&!placeholder)continue;
    const fg=channels(placeholder?getComputedStyle(e,'::placeholder').color:st.color);
    const a=lum(over(fg,bg)),b=lum(bg),ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    if(ratio<(parseFloat(st.fontSize)>=24||parseFloat(st.fontSize)>=18.66&&parseInt(st.fontWeight)>=700?3:4.5)){
     issues.add('contrast '+id+(placeholder?'::placeholder':'')+' '+fg.join(',')+' on '+bg.map(Math.round).join(',')+' '+ratio.toFixed(2));
    }
   }
   return {overflow,issues:[...issues],mode:document.documentElement.classList.contains('sage-dark')?'dark':document.documentElement.classList.contains('entry-light')?'light':'missing'};
  });
  // The masthead is painted behind fixed navigation. Text on SVG art and
  // the two-tone profile cover needs a visual check, not a flat CSS sample.
  for(const issue of result.issues){
   if(issue.includes('label.pref-option>input'))continue;
   if(theme==='light'&&/\.artboard>|button\.feed-profile@tab>/.test(issue))continue;
   const phoneTour=mobile&&name.startsWith('tour');
   if(theme==='light'&&!phoneTour&&/@(tab|menu)>span\.(full-label|phone-only)/.test(issue))continue;
   fail(issue);
  }
  if(result.overflow)fail('overflow');
  if(result.mode!==theme)fail('theme '+result.mode);
  if(out){
   fs.appendFileSync(out+'/'+prefix+'.jsonl',JSON.stringify({step,...result})+'\n');
   if(process.env.SHOTS&&name.match(new RegExp(process.env.SHOTS)))await page.screenshot({path:out+'/'+prefix+'-'+name+'.png',fullPage:true,timeout:16000});
  }
 }
 async function expand(name){
  const n=await page.evaluate(()=>{
   let n=0;
   for(const e of (document.querySelector('dialog[open]')||document).querySelectorAll('details:not([open])')){
    if(e.getClientRects().length){e.open=true;n++;}
   }
   return n;
  });
  if(n)await scan(name+'-expanded');
 }
 async function workspace(){
  await page.waitForSelector('nav button');
  const act=async(a,id='',data={})=>{
   step=a+'-'+id;
   await page.evaluate(([a,id,data])=>act(a,id,data),[a,id,data]);
  };
  async function visit(a,id='',label=a+(id?'-'+id:''),data={}){
   try{
    await act(a,id,data);
    await scan(label);
    await expand(label);
   }catch(e){fail(e.message.split('\n')[0]);}
   await page.evaluate(()=>document.querySelector('dialog[open]')?.close());
  }
  await page.waitForSelector('.story-social [data-social=thread]');
  for(const action of ['thread','repost']){
   const button=page.locator('[data-social='+action+']').first();
   if(await button.isVisible()){
    await button.evaluate(e=>e.click());
    await page.waitForSelector('.social-panel textarea:visible');
    await scan('social-'+action);
    await page.locator('[data-social=close]:visible').first().evaluate(e=>e.click());
   }
  }
  await visit('searchToggle');
  await act('searchToggle');
  await visit('dmList','','empty-chat');
  await sample.sampleWorkspace('direct',{mode:'send',id:'rio',message:'Review the test plan?'});
  await visit('dmList');
  await visit('dm','rio');
  await visit('dmReport','rio');
  await visit('listings');
  await visit('thread','incoming');
  await visit('compare','mine');
  const progress=(operation)=>sample.sampleWorkspace('project',{id:'incoming',operation,expected:0,note:'Please include a test summary.'});
  await progress('select');
  await visit('projects');
  await visit('thread','incoming','project-in-progress');
  await sample.sampleWorkspace('simulateDelivery',{id:'incoming'});
  await visit('thread','incoming','review-delivery');
  await progress('revise');
  await visit('thread','incoming','revision-requested');
  await sample.sampleWorkspace('simulateDelivery',{id:'incoming'});
  await progress('approve');
  await sample.sampleWorkspace('simulateDelivery',{id:'incoming'});
  await sample.sampleWorkspace('project',{id:'incoming',operation:'approve',expected:1,note:'Review complete.'});
  await visit('thread','incoming','project-complete');
  for(const a of ['updates','quickAdd','menu','account','findAll','security','help','rotateView','verifyMailboxView','edit','companyEditor'])await visit(a);
  for(const action of ['plans','intel','intelRole','orgHub','orgNew','teamList','teamNew','teamOpen:test','teamEdit','missions','buildLogic:alarm','buildLogic:equal','competitions','hostForm','board:relay','passport:self','dnaBrowse','dnaPick:0','dnaCompare','dnaPick:0','repFind','repHistory:self','repProject:work']){
   if(action==='dnaPick:0'&&step.startsWith('dnaCompare'))await visit('dnaPick','0','dna-comparison');
   else await visit(...action.split(':'));
  }
  const sections={
   Home:['create','composeExtra:code','chooseReaction:clock','comments:clock','reportView:clock','quotePost:clock','feed:news','feed:following','feed:latest','feed:explore'],
   Network:['person:rio','shareProfile:rio'],Companies:[],Marketplace:['create','bid:brief','respond:service','marketType:IP','marketType:Service','marketType:Request'],
   Profile:['create','projectEditor:work','historyAdd:Experience','historyEdit:exp'],
   Academy:['create','hubDetail:class','course:class','hubTab:mine'],
   Careers:['create','jobDetail:role','applyJob:role','hubTab:mine'],
   Industry:['create','hubDetail:lab','rfq:lab','hubTab:mine'],
   Saved:[],Settings:[]
  };
  for(const [area,actions] of Object.entries(sections)){
   await visit('tab',area);
   for(const a of actions){
    const [action,id]=a.split(':');
    await visit(action,id,area+'-'+a.replace(':','-'));
   }
  }
 }
 try{
  for(const path of routes){
   const name=path.replace(/\.html$/,'').replaceAll('/','-');
   step=name;
   // Keep previously read sample articles from hiding the standalone Pulse fixture.
   if(path==='app/pulse.html')await page.evaluate(()=>localStorage.removeItem('sage-pulse-seen-v1'));
   await page.goto(origin+'/'+path,{waitUntil:'domcontentloaded'});
   await page.waitForLoadState('load');
   if(path==='app/index.html'||path==='tour/index.html')await page.waitForSelector('nav button');
   if(path==='app/pulse.html')await page.waitForSelector('.sp-story');
   if(path==='founder/index.html')await page.waitForSelector('#signin:visible');
   await scan(name);
   await expand(name);
   if(mobile&&await page.isVisible('#menu')){
    await page.click('#menu');
    await scan(name+'-menu');
    await page.keyboard.press('Escape');
   }
   for(const [i,btn] of (await page.locator('.story-controls button:visible,.journey-tabs button:visible,.district-tabs button:visible,.slide-buttons button:visible,.sp-tabs button:visible,.logic-lab label:visible').all()).entries()){
    await btn.evaluate(e=>e.click());await scan(name+'-tab-'+i);
   }
   if(path==='index.html'){
    for(const [i,btn] of (await page.locator('.home-role-tabs button').all()).entries()){
     await btn.click(); await scan('role-'+i);
    }
   }
   if(path==='founder/index.html'){
    admin=true;
    await page.reload();
    await page.waitForSelector('#dashboard:visible');
    await scan('dashboard');await expand('dashboard');
    await page.waitForSelector('[data-new]');
    await page.locator('[data-new]').first().evaluate(e=>e.click());
    await scan('editorial-form');
    await page.locator('[data-wire]').first().evaluate(e=>e.click());
    await scan('editorial-inbox');
   }
   if(path==='app/index.html')await workspace();
   if(path==='tour/index.html'){
    await page.waitForSelector('nav button');
    await page.locator('nav [data-id=Inbox]').first().click();
    await page.waitForSelector('#view[data-area=Inbox]');
    await scan('tour-inbox');
    for(const action of ['tourMap','tourCompare']){
     await page.evaluate(a=>act(a),action);
     await scan(action);
    }
   }
  }
 }catch(e){fail(e.message.slice(0,250));}
 finally{await page.close();}
 console.log(prefix,count,'states');
}
(async()=>{
 if(out)fs.mkdirSync(out,{recursive:true});
 const browser=await require('playwright-core')[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'}:{});
 try{
  for(const [width,height] of [[390,844],[1440,900]]){
   await Promise.all(['light','dark'].map(theme=>run(browser,width,height,theme)));
  }
 }finally{await browser.close();}
 console.log(failures.slice(0,45));
 assert.equal(failures.length,0);
})().catch(err=>{console.error(err);process.exitCode=1;});
