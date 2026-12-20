// Serve local files by default. STAGING_UI=1 loads only public staging assets.
// All API calls are intercepted. No member credentials or writes are used.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const staging=process.env.STAGING_UI==='1';
const origin=staging?'https://cohort.sage-private-cohort-fteb.pages.dev':'https://member.invalid';
async function verify(browser,width){
 const p=await browser.newPage({viewport:{width,height:844},serviceWorkers:'block'});
 p.setDefaultTimeout(10000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const sample={};
 require('node:vm').runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window:sample});
 const simulate=sample.sampleWorkspace;
 let failure='state',submitted=0,complete=false,releaseRefresh,messages=0;
 await p.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin)return route.abort();
  if(url.pathname==='/api/member'){
   const data=request.postDataJSON(),action=data.action;
   if(action===failure)return route.abort();
   if(action==='browse'&&complete&&releaseRefresh===undefined)
    await new Promise(resolve=>{releaseRefresh=resolve});
   if(action==='message'){messages++;return route.fulfill({json:{}})}
   if(action==='reply'){submitted++;return route.fulfill({json:{}})}
   if(action==='logout')return route.fulfill({json:{}});
   if(action==='thread'&&complete){
    const result=await simulate(action,data);
    const bid=result.proposal;
    Object.assign(bid,{chosen:true,stage:'Completed',checkpoint:bid.plan.length});
    return route.fulfill({json:result});
   }
   if(['state','browse','thread'].includes(action))return route.fulfill({json:await simulate(action,data)});
   return route.fulfill({json:{items:[]}});
  }
  if(request.method()!=='GET'||!/^\/(app|assets)\//.test(url.pathname))return route.abort();
  if(staging)return route.continue();
  const file='.'+url.pathname+(url.pathname.endsWith('/')?'index.html':'');
  return fs.existsSync(file)?route.fulfill({path:file}):route.abort();
 });
 const click=async s=>p.locator(s+':visible').first().click();
 const button=a=>click('button[data-action="'+a+'"]');
 const at=n=>p.waitForSelector('#view[data-area="'+n+'"]');
 async function open(n){
  let s='nav [data-id="'+n+'"]';
  if(!await p.isVisible(s)){await click('nav .all-menu');s='dialog [data-id="'+n+'"]'}
  await click(s);await at(n);
  assert.equal(await p.locator('nav [aria-current=page]:visible').count(),1);
 }
 try{
  await p.goto(origin+'/app/');
  await p.getByText('Retry connection').waitFor();failure='';await button('retryStart');await at('Home');
  await open('Marketplace');await open('Academy');await p.goBack();await at('Marketplace');await p.goForward();await at('Academy');
  await p.reload();await at('Academy');
  await open('Saved');await open('Profile');
  for(const [name,action,fields] of [
   ['Marketplace','bid',{amount:'520',days:'3',plan:'Design\nVerification',message:'Sample verification plan'}],
   ['Careers','applyJob',{portfolio_url:'https://example.invalid/cv',message:'Application sample text'}],
   ['Industry','rfq',{quantity:'100 units',deadline:'Next month',message:'Sample quote requirements'}]
  ]){
   await open(name);await button(action);
   const input=k=>p.locator('dialog [name="'+k+'"]');
   for(const [k,v] of Object.entries(fields))await input(k).fill(v);
   await p.keyboard.press('Escape');await button(action);
   for(const [k,v] of Object.entries(fields))assert.equal(await input(k).inputValue(),v);
   await click('#dismiss');await button(action);
   assert.equal(await input('message').inputValue(),fields.message);
   failure='reply';await click('dialog form button.primary');await p.locator('dialog [role=alert]').getByText(/Could not confirm/).waitFor();
   await click('#dismiss');await button(action);assert.equal(await input('message').inputValue(),fields.message);
   failure='';await click('dialog form button.primary');await at('Inbox');
   await open(name);await button(action);assert.equal(await input('message').inputValue(),'');await click('#dismiss');
   console.log('PASS draft, failed request, restore and submit',width,name);
  }
  assert.equal(submitted,3);
  await open('Marketplace');await button('compare');await at('Inbox');complete=true;await button('thread');
  await p.getByText('Project complete',{exact:true}).waitFor();
  const reply=p.locator('dialog form[data-action=message]');
  await reply.locator('textarea').fill('Please confirm revision two.');
  assert(await reply.locator('button.primary').isDisabled());
  assert.equal(messages,0);
  releaseRefresh();
  await reply.locator('button.primary').click();
  await p.waitForSelector('dialog form[data-action=message] button.primary:enabled');
  assert.equal(messages,1);
  assert.equal(await p.locator('dialog').getByText(/All milestones approved/).count(),0);
  await click('#dismiss');
  if(!await p.isVisible('[data-action=logout]'))await button('account');
  failure='logout';await button('logout');await p.getByText('Retry sign-out').waitFor();
  await p.reload();await p.getByText('Retry sign-out').waitFor();
  assert.equal(await p.locator('nav button,form[data-action=login]').count(),0);
  failure='';await button('logout');await p.waitForSelector('form[data-action=login]');
  assert.deepEqual(errors,[]);console.log('PASS navigation, completion and sign-out',width);
 }finally{await p.close()}
}
(async()=>{
 const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'});
 try{for(const w of [390,1366])await verify(browser,w)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
