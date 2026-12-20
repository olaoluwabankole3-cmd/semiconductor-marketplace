const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
const {clean}=require('../lib/member-setup.cjs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
 for(const width of [390,1366]){
 const mobile=width===390;
 const p=await browser.newPage({viewport:{width,height:844},isMobile:mobile,hasTouch:mobile});
 p.setDefaultTimeout(4000);
 let signed=false,draft,finished;
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!=='https://member.invalid')return r.abort();
  if(u.pathname!=='/api/member'){
   const path='.'+u.pathname.replace(/\/$/,'/index.html');
   return fs.existsSync(path)?r.fulfill({path}):r.abort();
  }
  const b=r.request().postDataJSON();
  if(b.action==='register'){
   assert.equal(b.accepted,true);
   signed=true;
   return r.fulfill({json:{signedIn:true,recovery:'example-only'}});
  }
  if(!signed)return r.fulfill({status:401,json:{cohort:mobile,emailCodes:!mobile}});
  if(b.action==='setup'){
   if(b.op==='draft')draft=clean(b.details,false);
   if(b.op==='finish')finished=clean(b.details,true);
   return r.fulfill({json:b.op==='read'?{draft}:{ok:true}});
  }
  return r.fulfill({json:{uid:'qa',cohort:mobile,profile:null}});
 });
 const next=()=>p.click('form button.primary');
 const fill=async fields=>{for(const [key,value] of Object.entries(fields))await p.fill('[name='+key+']',value)};
 try{
 await p.goto('https://member.invalid/app/?join=1');
 await fill({...(mobile?{invitation:'a'.repeat(32)}:{}),username:'example@example.invalid',password:'Fictional-test-234'});
 if(!mobile)await fill({emailCode:'12345678'});
 await p.check('[name=accepted]');await next();
 await p.check('.access-save input');await next();
 await fill({first:'Ada',last:'Test',handle:'ada_test',birth:'1999-05-12'});await next();
 await p.getByText(mobile?'New to semiconductors':'Company representative',{exact:true}).click();await next();
 await p.click(mobile?'[data-id=learn]':'[data-id=find]');await p.click('[data-id=network]');await next();
 await p.waitForSelector('[data-journey="4"]');await p.reload();
 await fill({skills:'Digital logic, FPGA'});await next();
 await p.waitForSelector('[data-journey="5"]');
 await fill({headline:'Exploring digital logic'});await next();
 await p.waitForSelector('[data-journey="6"]');await next();
 const route=await p.locator('.journey-routes button').first().getAttribute('data-id');
 assert.match(route,mobile?/academy/i:/market/i);
 assert.equal(finished.settings.birth,'1999-05-12');
 assert.equal(JSON.stringify(finished.profile).includes('1999'),false);
 console.log(width,route,'passed');
 }catch(e){console.log((await p.innerText('body')).slice(-500));throw e}
 await p.close();
 }
 }finally{await browser.close()}
})();
