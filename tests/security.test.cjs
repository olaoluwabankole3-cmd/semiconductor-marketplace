const test=require('node:test'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const api=require('../api/member');
const {passwordIssue}=require('../lib/security.cjs');
test('range lookup uses a padded five-character prefix only and ignores padding',async t=>{
 const value='disposable phrase for the test';
 const hash=crypto.createHash('sha1').update(value).digest('hex').toUpperCase();
 let count=2;
 t.mock.method(global,'fetch',async (url,options)=>{
  assert.equal(url,'https://api.pwnedpasswords.com/range/'+hash.slice(0,5));
  assert.equal(options.headers['Add-Padding'],'true');
  assert.equal(options.body,undefined);
  assert.equal(options.redirect,'error');
  return new Response(hash.slice(5)+':'+count+'\r\n');
 });
 assert.match(await passwordIssue(value),/known data breach/);
 count=0;assert.equal(await passwordIssue(value),'');
});
test('screening outages and malformed responses stop a new password',async t=>{
 const mock=t.mock.method(global,'fetch',async()=>new Response('try again'));
 await assert.rejects(passwordIssue('a disposable password'),/unavailable/);
 mock.mock.mockImplementation(async()=>{throw Error('offline')});
 await assert.rejects(passwordIssue('a disposable password'),/unavailable/);
});
test('code replacement binds password, member and session and only persists the digest',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://unit.supabase.co',FUSEIN_PUBLISHABLE_KEY:'test',FUSEIN_RATE_SECRET:'x'.repeat(36)});
 const uid=crypto.randomUUID(),jwt='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let stage='',writes=0,digest;
 t.mock.method(global,'fetch',async(url,o)=>{
  if(url.endsWith('member_access'))return Response.json(stage!=='expired');
  if(url.endsWith('gateway_rate')){
   assert.equal(o.headers.Authorization,undefined);return Response.json(stage!=='limited');
  }
  if(url.endsWith('/user'))return Response.json({id:uid,email:stage==='founder'?'admin@example.org':'user@members.fusein.invalid'});
  if(url.includes('/token?')){
   assert.equal(JSON.parse(o.body).email,'user@members.fusein.invalid');
   if(stage==='wrong')return Response.json({},{status:400});
   return Response.json({access_token:'fresh',user:{id:stage==='other'?'other':uid}});
  }
  assert.ok(url.endsWith('sage_replace_recovery'));writes++;
  assert.equal(o.headers.Authorization,'Bearer fresh');
  digest=JSON.parse(o.body).proof;
  assert.deepEqual(Object.keys(JSON.parse(o.body)),['proof']);
  return Response.json(stage!=='locked');
 });
 for(const [mode,status] of [['expired',401],['limited',429],['wrong',400],['founder',403],['other',503],['locked',409],['ok',200]]){
  stage=mode;
  const req={headers:{origin:'https://test.local',host:'test.local','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.2',cookie:'__Host-fusein='+jwt},method:'POST',body:{action:'replaceCode',username:'untrusted',password:'example only passphrase'}};
  const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(data){this.data=data}};
  await api(req,res);assert.equal(res.code,status,mode);
  if(status===200){
   assert.match(res['Set-Cookie'],/fresh; Path=\/; Secure; HttpOnly; SameSite=Strict/);
   assert.equal(crypto.createHash('sha256').update(res.data.recovery.replaceAll('-','')).digest('hex'),digest);
  }else{assert.ok(!res.data.recovery);assert.ok(!res['Set-Cookie']);}
 }
 assert.equal(writes,2);
});
test('members can replace a lost code in Help without exposing the option to founders',async()=>{
 const vm=require('node:vm'),nodes={};
 const document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 const src=require('node:fs').readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
 await vm.runInNewContext(src+`
 (async()=>{
   me={admin:true};api=async()=>({items:[]});
   await support();assert.doesNotMatch($('#editor').innerHTML,/rotateView/);
   me={admin:false};await support();
   assert.match($('#editor').innerHTML,/rotateView/);
   await act('rotateView');assert.match($('#editor').innerHTML,/autocomplete="current-password"/);
   api=async(action,b)=>{assert.equal(action,'replaceCode');assert.equal(b.password,'current');return {recovery:'sample',signedIn:true}};
   await act('replaceCode','',{password:'current'});
   assert.equal($('#recovery').textContent,'sample');
   assert.equal($('#editor').innerHTML,'');
   assert.doesNotMatch(view.innerHTML,/class="identity"/);
   assert.match(view.innerHTML,/previous recovery code has expired/);
   gate('recover');assert.match(view.innerHTML,/Lost your private code/);
 })()`,{assert,document,window:{scrollTo(){},addEventListener(){}},history:{replaceState(){}}});
});

test('password screening retries a transient outage once and still checks the result',async t=>{
 const value='temporary example for simulated outage';
 const suffix=crypto.createHash('sha1').update(value).digest('hex').toUpperCase().slice(5);
 let calls=0;
 t.mock.method(global,'fetch',async()=>++calls===1?new Response(null,{status:503}):new Response(suffix+':1'));
 assert.match(await passwordIssue(value),/known data breach/);
 assert.equal(calls,2);
});
