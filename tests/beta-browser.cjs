// Run from the repository root with playwright-core and a local Chromium binary.
// All requests are intercepted. No real accounts or external services.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://member.invalid';
(async()=>{
 const bin=process.env.QA_BROWSER==='packaged'?require('@sparticuz/chromium'):null;
 const browser=await chromium.launch(bin?{args:bin.args.filter(a=>a!=='--single-process'),executablePath:await bin.executablePath()}:{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
 for(const [width,height] of [[390,844],[320,568],[844,390],[700,815],[768,1024],[1024,768],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<=700,hasTouch:width<=700});
  page.setDefaultTimeout(3500);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/api/founder'){
    const {action}=req.postDataJSON();
    const json=action==='betaMetrics'?{registered:8,newMembers:4,profiles:6,active:4,returning:2,blocked:1,partial:2,completed:3,openHelp:2,asof:new Date().toISOString()}:
     action==='counts'?{}:{authenticated:true,members:[],records:[],items:[],results:[],capacity:20,accepting:false};
    return route.fulfill({json});
   }
   const path='.'+url.pathname;
   return fs.existsSync(path)&&fs.statSync(path).isFile()?route.fulfill({path}):route.abort();
  });
  await page.goto(origin+'/founder/index.html');
  await page.waitForSelector('#beta-grid strong');
  assert.equal(await page.locator('#beta-grid strong').count(),6);
  assert.match(await page.innerText('#beta-grid'),/75% complete/);
  assert.match(await page.innerText('#beta-grid'),/50% of active/);
  await page.click('#beta-health summary');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#beta-health').getBoundingClientRect().right<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log('PASS founder',width,height);await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
