// Run against the locally packaged preview. All network responses are synthetic.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=new Map(JSON.parse(fs.readFileSync(process.argv[2])).map(f=>[f.file,Buffer.from(f.data,'base64')]));
const hdrs=Object.fromEntries(JSON.parse(src.get('vercel.json')).headers[0].headers.map(i=>[i.key,i.value]));
const base='https://app-test.invalid';
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2',png:'image/png'};
const engine=process.env.ENGINE||'chromium';
const qr='data:image/svg+xml;base64,'+Buffer.from('<svg width="120" height="120" xmlns="http://www.w3.org/2000/svg"><path d="M5 5h110v110H5z"/></svg>').toString('base64');
async function check(browser,width,theme){
 const ctx=await browser.newContext({viewport:{width,height:width<600?820:900},isMobile:width<600,hasTouch:width<600,colorScheme:theme,reducedMotion:'reduce'});
 const p=await ctx.newPage(),sample={},errors=[];
 p.setDefaultTimeout(7500);
 p.on('pageerror',e=>errors.push(e.message));
 vm.runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window:sample,history:{replaceState(){}},crypto,atob,btoa,TextEncoder});
 const device={id:'one',name:'SAGE 000001'},backup={id:'two',name:'SAGE 000002'};
 let logged=true,enabled=false,logins=0,needsProfile=false;
 await ctx.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin!==base){errors.push(u.origin);return r.abort();}
  if(u.pathname!=='/api/member'){
   const path='public'+u.pathname.replace(/\/$/,'/index.html');
   if(!src.has(path))return r.abort();
   return r.fulfill({body:src.get(path),contentType:types[path.split('.').pop()],headers:hdrs});
  }
  const a=r.request().postDataJSON();
  const reply=(json,status=200)=>r.fulfill({json,status});
  switch(a.action){
   case 'state':if(!logged)return reply({googleAuth:true,message:'Sign in to continue.'},401);
    return reply({...await sample.sampleWorkspace('state',a),...(needsProfile?{profile:null}:{}),admin:true,mfaAvailable:true,mfaVerified:enabled});
   case 'requests':return reply({items:[]});
   case 'mfaStatus':return reply({factors:enabled?[device,backup]:[]});
   case 'mfaEnroll':return reply({...device,qr,secret:'EXAMPLEONLY'});
   case 'mfaConfirm':enabled=true;return reply({enabled});
   case 'mfaLogin':
    if(a.factor!=='two'||a.otp!=='123456')return reply({message:'Try the next code.'},400);
    logged=true;return reply({signedIn:true});
   case 'login':logins++;return reply({signedIn:false,mfaRequired:true,factors:[device,backup]});
   case 'logout':logged=false;return reply({});
   case 'inboxStatus':return reply({dmUnread:0});
   default:try{return reply(await sample.sampleWorkspace(a.action,a)||{});}catch{return reply({});}
  }
 });
 async function layout(label){
  const gap=await p.evaluate(()=>Math.max(...[document.documentElement,...document.querySelectorAll('dialog[open]')].map(e=>e.scrollWidth-e.clientWidth)));
  assert(gap<2,label+' overflow '+gap);
  assert.equal(await p.locator('html.sage-dark').count(),Number(theme==='dark'));
  if(label!=='verify'){
   const contrast=await p.evaluate(()=>{
    function luminance(rgb){
     const [r,g,b]=rgb.match(/\d+/g).slice(0,3).map(Number).map(v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);
     return .2126*r+.7152*g+.0722*b;
    }
    const pane=luminance(getComputedStyle(document.querySelector('dialog')).backgroundColor);
    return [...document.querySelectorAll('.mfa-panel h2,.mfa-panel label,.mfa-panel strong')].map(e=>{
     const ink=luminance(getComputedStyle(e).color);
     return (Math.max(ink,pane)+.05)/(Math.min(ink,pane)+.05);
    });
   });
   assert(Math.min(...contrast)>=4.5,label+' contrast '+contrast);
  }
  if(process.env.AUDIT_DIR)await p.screenshot({path:process.env.AUDIT_DIR+'/'+[engine,width,theme,label].join('-')+'.png'});
 }
 const click=s=>p.locator(s+':visible').first().click();
 try{
  await p.goto(base+'/app/?settings=1');
  await click('button[data-action=security]');
  await click('button[data-action=mfaStatus]');
  await p.fill('dialog [name=password]','Synthetic input only');
  await click('form[data-action=mfaEnroll] button.primary');
  await p.waitForSelector('img.mfa-qr');
  await p.waitForFunction(()=>document.querySelector('.mfa-qr')?.naturalWidth>0);
  await layout('setup');
  await click('.mfa-panel summary');
  assert.equal(await p.textContent('.mfa-key'),'EXAMPLEONLY');
  await p.fill('dialog [name=otp]','123456');
  await click('form[data-action=mfaConfirm] button.primary');
  await p.waitForSelector('dialog h2:text("authentication is on")');
  assert.equal(await p.locator('.mfa-key').count(),0);
  assert.equal(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes('EXAMPLEONLY')),false);
  await click('#dismiss');
  await click('.prefs [data-action=logout]');
  await p.fill('input[name=email]','qa@example.org');
  await p.fill('input[name=password]','Synthetic input only');
  await click('form[data-action=login] .primary');
  await p.waitForSelector('[data-screen=verify]');
  assert.equal(await p.locator('input[name=password]').count(),0);
  await layout('verify');
  await p.fill('[name=otp]','000000');
  await click('form[data-action=mfaLogin] .primary');
  await p.waitForSelector('#access-note:text("Try the next code.")');
  await p.selectOption('[name=factor]','two');
  await p.fill('[name=otp]','123456');
  await click('form[data-action=mfaLogin] .primary');
  await p.waitForSelector('nav button');
  assert(logged&&logins===1);
  needsProfile=true;
  await p.goto(base+'/app/?settings=1');
  await click('[data-screen=security] [data-action=mfaStatus]');
  await p.waitForSelector('.mfa-device');
  await layout('backup');
  await click('button[data-action=mfaRemoveView]');
  await p.waitForSelector('form[data-action=mfaRemove]');
  await layout('remove');
  assert.deepEqual(errors,[]);
  console.log('PASS',engine,width,theme);
 }catch(e){console.error(errors,await p.locator('body').innerText().then(x=>x.slice(-230)));throw e;}
 finally{await ctx.close();}
}
(async()=>{
 const browser=await require('playwright-core')[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'}:{});
 try{for(const width of [375,1366])for(const theme of ['light','dark'])await check(browser,width,theme);}
 finally{await browser.close();}
})().catch(e=>{console.error(e.message,e.stack.split('\n').find(l=>l.includes('mfa-browser.cjs')));process.exitCode=1;});
