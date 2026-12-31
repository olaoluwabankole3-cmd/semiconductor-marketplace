const test=require('node:test');
const assert=require('node:assert/strict');
const member=require('../api/member.js');

test('password diagnostics use only status and fixed labels and distinguish outages from account denials',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://offline.supabase.co',FUSEIN_PUBLISHABLE_KEY:'mock',
   FUSEIN_RATE_SECRET:'x'.repeat(40),SAGE_COHORT:'false',SAGE_EMAIL_CODES:'false'});
 const logs=[];
 t.mock.method(console,'warn',(...parts)=>logs.push(parts));
 let now=Date.UTC(2026,11,31,16);
 t.mock.method(Date,'now',()=>now);
 const secret='Never-log-this-test-password!';
 const email='private@example.org';
 let reply,access=true;
 t.mock.method(global,'fetch',async url=>{
  if(url.endsWith('/gateway_rate'))return Response.json(true);
  if(url.endsWith('/activation_allowed'))return Response.json(false);
  if(url.endsWith('/member_access'))return Response.json(access,{status:access===null?503:200});
  if(url.endsWith('/auth/v1/token?grant_type=password'))return reply();
  throw Error('Unexpected call');
 });
 const rejection={message:'We couldn’t sign you in. Check your email or username and password.'};
 async function check(handler,status,category,expected=503){
  logs.length=0;
  reply=handler;
  const req={method:'POST',body:{action:'login',username:email,password:secret},
   headers:{origin:'https://unit.test',host:'unit.test','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.5'}};
  const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(x){this.data=x}};
  await member(req,res);
  assert.equal(res.code,expected);
  if(expected===401)assert.deepEqual(res.data,rejection);
  if(expected===503)assert.match(res.data.message,/temporarily unavailable/);
  if(expected===429)assert.match(res.data.message,/Too many/);
  if(expected===200)assert.ok(res.data.signedIn&&res['Set-Cookie']);
  else assert.equal(res['Set-Cookie'],undefined);
  assert.deepEqual(logs,category?[['SAGE password sign-in',JSON.stringify({status,category})]]:[]);
  for(const value of [secret,email,'test-recovery-token'])assert.ok(!JSON.stringify([logs,res.data]).includes(value));
 }
 const fail=(status,code)=>()=>Response.json({message:email,error_code:code,access_token:secret},{status});
 const ok=()=>Response.json({user:{email_confirmed_at:'yes'},access_token:'s'.repeat(120)});
 await check(fail(400,'invalid_credentials'),400,'credentials_rejected',401);
 await check(fail(403,'test-recovery-token'),403,'provider_rejected');
 await check(fail(400,'captcha_failed'),400,'challenge_failed');
 await check(fail(429,secret),429,'rate_limited',429);
 await check(fail(502,secret),502,'provider_unavailable');
 await check(()=>new Response(email,{status:403}),403,'non_json_response');
 await check(()=>{throw new DOMException(secret,'TimeoutError')},0,'timeout',503);
 await check(()=>{throw Error(secret)},0,'transport',503);
 await check(()=>Response.json({user:{email}}),200,'confirmation_missing',401);
 await check(fail(403,'user_banned'),403,'account_restricted',401);
 await check(()=>Response.json({user:{email_confirmed_at:'yes'}}),200,'invalid_response');
 await check(ok,200,null,200);
 access=false;
 await check(ok,200,'membership_denied',401);
 access=null;
 await check(ok,200,'membership_unavailable',503);
 now=Date.UTC(2027,0,1,16);
 await check(fail(400,'invalid_credentials'),400,null,401);
});

test('recover brief connectivity failures without replaying submitted passwords or rate counters',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://offline.supabase.co',FUSEIN_PUBLISHABLE_KEY:'test',
  FUSEIN_RATE_SECRET:'x'.repeat(40),SAGE_COHORT:'false',SAGE_EMAIL_CODES:'false'});
 t.mock.method(console,'warn',()=>{});
 const req={method:'POST',headers:{origin:'https://qa.test',host:'qa.test','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.12'},
  body:{action:'login',username:'tester@example.org',password:'Only-in-test-0088'}};
 let calls,plan;
 t.mock.method(global,'fetch',async url=>{
  const route=new URL(url).pathname.split('/').pop();
  calls.push(route);
  const outcome=plan[route]?.shift();
  if(typeof outcome==='string')throw Object.assign(new TypeError('Connection failed'),{cause:{code:outcome}});
  if(outcome instanceof Response)return outcome;
  if(outcome===false)return Response.json(false);
  if(outcome)return Response.json({},{status:outcome});
  if(route==='token')return Response.json({access_token:'s'.repeat(80),user:{email_confirmed_at:'ok'}});
  if(route==='activation_allowed')return Response.json(false);
  if(route==='gateway_rate'||route==='member_access')return Response.json(true);
  throw Error('Unexpected request');
 });
 async function run(stubs,status,ordered){
  calls=[];plan=stubs;
  const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(x){this.data=x}};
  await member(req,res);
  assert.equal(res.code,status);
  assert.deepEqual(calls,ordered.split(' '));
  assert.equal(!!res['Set-Cookie'],status===200);
  return res;
 }
 const before='gateway_rate gateway_rate activation_allowed';
 await run({activation_allowed:[503]},200,before+' activation_allowed token member_access');
 await run({activation_allowed:[503,503]},503,before+' activation_allowed');
 await run({activation_allowed:[new Response('',{status:503,headers:{'Retry-After':'60'}})]},503,before);
 await run({member_access:[502]},200,before+' token member_access member_access');
 await run({member_access:[new Response('tru')]},200,before+' token member_access member_access');
 await run({member_access:[new Response(''),Response.json({})]},503,before+' token member_access member_access');
 await run({member_access:['ECONNRESET',503]},503,before+' token member_access member_access');
 await run({token:['EAI_AGAIN']},200,before+' token token member_access');
 await run({token:['ECONNREFUSED','ECONNREFUSED']},503,before+' token token');
 for(const outcome of ['ECONNRESET','UND_ERR_SOCKET',502,503,504])
  await run({token:[outcome]},503,before+' token');
 const limited=await run({token:[new Response('',{status:429,headers:{'Retry-After':'42'}})]},429,before+' token');
 assert.equal(limited.data.retryAfter,42);assert.equal(limited['Retry-After'],'42');
 const denied=await run({gateway_rate:[false]},429,'gateway_rate');
 assert.ok(denied.data.retryAfter>0&&denied.data.retryAfter<=3600);
 await run({gateway_rate:[503]},503,'gateway_rate');
});
