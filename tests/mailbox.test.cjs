const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../api/member');
test('mailbox enrollment is opt-in, purpose-bound, single use and separate from founder and private recovery',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'demo',FUSEIN_RATE_SECRET:'s'.repeat(40),SAGE_EMAIL_CODES:'false',SAGE_RESEND_KEY:'mock'});
 const pending=new Map();
 let wait=0,providerDown=false,sent=0,code,registered=false,verified=false,recovery,alias;
 t.mock.method(global,'fetch',async(url,init)=>{
   if(url.startsWith('https://api.pwnedpasswords.com/range/'))return new Response('F'.repeat(35)+':5');
   const b=JSON.parse(init.body);
   if(url.endsWith('gateway_rate'))return Response.json(true);
   if(url.endsWith('activation_allowed'))return Response.json(b.address==='owner@example.org');
   if(url==='https://api.resend.com/emails'){
    assert.equal(b.from,'SAGE <accounts@auth.sagenetwork.site>');
    assert.deepEqual(b.to,['member@example.org']);assert.equal(init.headers.Authorization,'Bearer mock');
    if(providerDown)return Response.json({},{status:403});
    code=b.text.match(/[0-9]{8}/)[0];sent++;return Response.json({id:'sample'});
   }
   if(url.endsWith('/sage_request_mail')){
    assert.match(b.alias_key,/^em_/);assert.match(b.proof,/^[a-f0-9]{64}$/);
    assert.ok(!init.body.includes('example.org'));
    if(wait)return Response.json({wait});
    const issued=!b.invited&&(b.purpose!=='recover'||verified);
    if(issued)pending.set(b.purpose,b.proof);
    return Response.json({issued,delay:30});
   }
   if(url.endsWith('/sage_email_code')){
    if(b.operation==='consume')return Response.json(pending.get('register')===b.proof&&pending.delete('register'));
    if(b.operation==='bind'){verified=registered&&alias===b.alias_key&&b.proof===recovery;return Response.json(verified);}
   }
   if(url.endsWith('member-accounts')){
    if(b.action==='register'){registered=true;alias=b.username;}
    else if(b.previous!==pending.get('recover')||b.username!==alias)return Response.json({ok:false},{status:401});
    pending.delete('recover');recovery=b.digest;return Response.json({ok:true});
   }
   if(url.includes('/auth/v1/token'))return Response.json({user:{email_confirmed_at:'yes'},access_token:'x'.repeat(100)});
   if(url.endsWith('member_access'))return Response.json(true);
   throw Error('unexpected request');
 });
 async function call(action,expected,data={}){
   const req={method:'POST',headers:{origin:'https://demo.test',host:'demo.test','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.10'},body:{action,username:'member@example.org',accepted:true,password:'not-a-real-password',...data}};
   const res={setHeader(){},status(n){this.code=n;return this},json(data){this.data=data}};
   await api(req,res);assert.equal(res.code,expected);return res.data;
 }
 await call('sendCode',400,{purpose:'register'});assert.equal(sent,0);
 process.env.SAGE_EMAIL_CODES='true';
 await call('sendCode',200,{purpose:'register',username:'owner@example.org'});
 await call('sendCode',200,{purpose:'recover'});assert.equal(sent,0);
 await call('register',400);
 const accepted=await call('sendCode',200,{purpose:'register'});
 assert.equal(accepted.retryAfter,30);assert.equal(sent,1);
 wait=24;
 assert.equal((await call('sendCode',429,{purpose:'register'})).retryAfter,24);
 assert.equal(sent,1);wait=0;
 await call('register',400,{emailCode:'00000000'});
 assert.ok((await call('register',200,{emailCode:code})).recovery);assert.ok(verified);
 await call('register',400,{emailCode:code});
 await call('recover',400,{emailCode:code});
 await call('sendCode',200,{purpose:'recover'});assert.equal(sent,2);
 assert.ok((await call('recover',200,{emailCode:code})).signedIn);
 await call('recover',400,{emailCode:code});
 providerDown=true;
 assert.match((await call('sendCode',503,{purpose:'recover'})).message,/couldn’t send/);
});

test('email controls disable immediately, count down, re-enable and show errors inline',async()=>{
 const source=require('node:fs').readFileSync('app/work.js','utf8');
 const button={isConnected:true},status={classList:{toggle(k,v){this.error=v;}}},input={value:'me@example.org'};
 let tick,now=0,attempt=0;
 const ctx={Date:{now:()=>now},setTimeout:f=>{tick=f;return 1},clearTimeout:()=>{},$:(s)=>s==='#delivery'?status:s.includes('button')?button:input,
 api:async()=>{attempt++;if(attempt===1)return {message:'Request received',retryAfter:30};throw Object.assign(Error('Please wait'),{retryAfter:60});}};
 require('node:vm').runInNewContext(source.slice(source.indexOf('const mailWaits='),source.indexOf('function toggleEmailFields')),ctx);
 const pending=ctx.requestMailCode('register');
 assert.equal(button.disabled,true);assert.match(status.textContent,/Requesting/);
 await ctx.requestMailCode('register');await pending;
 assert.equal(attempt,1);assert.match(button.textContent,/30s/);
 now=1000;tick();assert.match(button.textContent,/29s/);
 now=30000;tick();assert.equal(button.disabled,false);
 await ctx.requestMailCode('register');
 assert.equal(status.textContent,'Please wait');assert.ok(status.classList.error);
 assert.match(button.textContent,/1m 00s/);assert.ok(button.disabled);
});
