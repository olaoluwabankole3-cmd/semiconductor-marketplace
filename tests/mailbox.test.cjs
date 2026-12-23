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
    const issued=!b.invited&&(b.purpose==='register'?!registered:verified);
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
 assert.deepEqual(await call('sendCode',200,{purpose:'register'}),accepted);assert.equal(sent,1);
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

test('legacy enrollment requires the original email, current password and the requesting member session',async t=>{
 const crypto=require('node:crypto');
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'demo',FUSEIN_RATE_SECRET:'s'.repeat(40),SAGE_EMAIL_CODES:'true',SAGE_RESEND_KEY:'mock'});
 const uid=crypto.randomUUID(),jwt='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 const username='member@example.org',alias='em_'+BigInt('0x'+crypto.createHash('sha256').update('fusein:email-login:v1:'+username).digest('hex')).toString(36).padStart(50,'0').slice(-21);
 const email=alias+'@members.fusein.invalid';
 let founder=false,invited=false,code,proof,sends=0,closed=0;
 t.mock.method(global,'fetch',async(url,o)=>{
  const b=JSON.parse(o.body||'{}');
  if(url.endsWith('member_access'))return Response.json(true);
  if(url.endsWith('gateway_rate')){assert.equal(o.headers.Authorization,undefined);return Response.json(true);}
  if(url.endsWith('/user'))return Response.json({id:uid,email:founder?'owner@example.org':email});
  if(url.endsWith('activation_allowed'))return Response.json(invited);
  if(url.includes('/token?')){
   assert.equal(b.email,email);
   return b.password==='test-passphrase'?Response.json({user:{id:uid},access_token:'temporary'}):Response.json({},{status:400});
  }
  if(url.endsWith('/logout?scope=local')){
   assert.equal(o.headers.Authorization,'Bearer temporary');closed++;return Response.json({});
  }
  if(url.endsWith('/sage_member_mail')){
   assert.equal(b.alias_key,alias);assert.match(b.proof,/^[0-9a-f]{64}$/);
   if(b.op==='issue'){
    assert.equal(o.headers.Authorization,'Bearer temporary');proof=b.proof;return Response.json({issued:true,delay:30});
   }
   assert.equal(b.op,'confirm');
   if(b.proof!==proof)return Response.json({status:'invalid'});
   proof=null;return Response.json({status:'enabled'});
  }
  if(url==='https://api.resend.com/emails'){
   sends++;assert.deepEqual(b.to,[username]);assert.match(b.text,/enable password recovery/);
   code=b.text.match(/\d{8}/)[0];return Response.json({id:'sample'});
  }
  throw Error('unexpected request');
 });
 async function call(action,status,options={},session=jwt){
  const req={method:'POST',headers:{origin:'https://demo.test',host:'demo.test','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.10',cookie:'__Host-fusein='+session},body:{action,username,password:'test-passphrase',...options}};
  const res={setHeader(){},status(n){this.code=n;return this},json(d){this.data=d}};
  await api(req,res);assert.equal(res.code,status);return res.data;
 }
 await call('sendCode',400,{purpose:'enroll'});
 await call('enrollMailbox',401,{},'');
 founder=true;await call('enrollMailbox',400);founder=false;
 invited=true;await call('enrollMailbox',403);invited=false;
 await call('enrollMailbox',400,{username:'other@example.org'});
 await call('enrollMailbox',400,{password:'wrong'});assert.equal(sends,0);
 const result=await call('enrollMailbox',200);
 assert.equal(result.retryAfter,30);assert.equal(sends,1);assert.equal(closed,1);
 assert.ok(!JSON.stringify(result).includes(code));
 await call('confirmMailbox',400,{emailCode:'00000000'});
 await call('confirmMailbox',400,{emailCode:code},jwt+'other');
 assert.ok((await call('confirmMailbox',200,{emailCode:code})).verified);
 await call('confirmMailbox',400,{emailCode:code});
});
test('recovery method selects only one required credential and Help offers setup only when eligible',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={value:'',close(){},showModal(){}},addEventListener(){}};
 const src=require('node:fs').readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
 await require('node:vm').runInNewContext(src+`
 (async()=>{
  emailCodes=true;
  $('input[name=username]').value='me@example.org';
  gate('recover');assert.match(view.innerHTML,/Recovery method/);
  const otp=$('input[name=emailCode]'),backup=$('input[name=code]');
  assert.ok(otp.required&&backup.disabled);
  $('#recovery-method').value='private';toggleEmailFields();
  assert.ok(otp.disabled&&backup.required&&!backup.disabled);
  me={admin:false};let mailStatus='unverified';api=async()=>({items:[],mailStatus});
  await support();assert.match($('#editor').innerHTML,/Enable email recovery/);
  await act('verifyMailboxView');assert.match($('#editor').innerHTML,/Current password/);
  mailStatus='verified';await support();assert.match($('#editor').innerHTML,/Email recovery is enabled/);
  assert.doesNotMatch($('#editor').innerHTML,/verifyMailboxView/);
  mailStatus='unverified';me.admin=true;await support();assert.doesNotMatch($('#editor').innerHTML,/verifyMailboxView/);
 })()`,{assert,document,window:{addEventListener(){},scrollTo(){}},history:{replaceState(){}}});
});
