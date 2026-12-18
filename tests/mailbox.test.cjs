const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../api/member');
test('mailbox enrollment is opt-in, purpose-bound, single use and separate from founder and private recovery',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'demo',FUSEIN_RATE_SECRET:'s'.repeat(40),SAGE_EMAIL_CODES:'false',SAGE_RESEND_KEY:'mock'});
 const pending=new Map();
 let sent=0,code,registered=false,verified=false,recovery,alias;
 t.mock.method(global,'fetch',async(url,init)=>{
   if(url.startsWith('https://api.pwnedpasswords.com/range/'))return new Response('F'.repeat(35)+':5');
   const b=JSON.parse(init.body);
   if(url.endsWith('gateway_rate'))return Response.json(true);
   if(url.endsWith('activation_allowed'))return Response.json(b.address==='owner@example.org');
   if(url==='https://api.resend.com/emails'){
    assert.equal(b.from,'SAGE <accounts@auth.sagenetwork.site>');
    assert.deepEqual(b.to,['member@example.org']);assert.equal(init.headers.Authorization,'Bearer mock');
    code=b.text.match(/[0-9]{8}/)[0];sent++;return Response.json({id:'sample'});
   }
   if(url.endsWith('/sage_email_code')){
    assert.match(b.alias_key,/^em_/);assert.match(b.proof,/^[a-f0-9]{64}$/);
    assert.ok(!init.body.includes('example.org'));
    if(b.operation==='issue'){
      if(b.purpose==='recover'&&!verified)return Response.json(false);
      pending.set(b.purpose,b.proof);return Response.json(true);
    }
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
 await call('sendCode',200,{purpose:'register'});assert.equal(sent,1);
 await call('register',400,{emailCode:'00000000'});
 assert.ok((await call('register',200,{emailCode:code})).recovery);assert.ok(verified);
 await call('register',400,{emailCode:code});
 await call('recover',400,{emailCode:code});
 await call('sendCode',200,{purpose:'recover'});assert.equal(sent,2);
 assert.ok((await call('recover',200,{emailCode:code})).signedIn);
 await call('recover',400,{emailCode:code});
});
