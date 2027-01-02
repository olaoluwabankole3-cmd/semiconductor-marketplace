'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const api=require('../api/member.js'),google=require('../lib/google-auth.cjs');
const uid='00000000-0000-4000-8000-000000000001',fid='00000000-0000-4000-8000-000000000002';
const host='sage.example.org';
const token=aal=>'fixture.'+Buffer.from(JSON.stringify({aal,sub:uid})).toString('base64url')+'.local';
function fixture(t){
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://zbzhaotfcqylybblzsib.supabase.co',
  FUSEIN_RATE_SECRET:'s'.repeat(40),FUSEIN_PUBLISHABLE_KEY:'example',VERCEL_ENV:'production',
  SAGE_COHORT:'false',SAGE_GOOGLE_AUTH:'true',SAGE_GOOGLE_ORIGIN:'https://'+host});
 const user={id:uid,email_confirmed_at:'now',email:'emberqa@members.fusein.invalid',
  identities:[{provider:'google',identity_data:{email_verified:true}}],
  factors:[{id:fid,status:'verified',factor_type:'totp',friendly_name:'SAGE 123abc'}]};
 const state={user,allowed:true,rate:true,aal:'aal2',calls:[]};
 const grant=aal=>({user,expires_in:3600,access_token:token(aal),refresh_token:'private-refresh'});
 t.mock.method(global,'fetch',async(url,init)=>{
  const path=new URL(url).pathname;
  state.calls.push(path);
  if(path.endsWith('/gateway_rate'))return Response.json(state.rate);
  if(path.endsWith('/token'))return Response.json(grant('aal1'));
  if(path.endsWith('/sage_google_admit'))return Response.json(state.admission||'ok');
  if(path.endsWith('/user'))return Response.json(user);
  if(path.endsWith('/challenge'))return Response.json({id:uid});
  if(path.endsWith('/verify'))return Response.json(grant(state.aal));
  if(path.endsWith('/logout'))return new Response(null,{status:204});
  if(path.endsWith('/member_access'))return Response.json(JSON.parse(init.body).admin_only?!!state.admin:state.allowed);
  throw Error('unhandled request');
 });
 const headers={host,origin:'https://'+host,'x-vercel-forwarded-for':'192.0.2.73','content-type':'application/json'};
 function response(){
  const map={};
  return {setHeader(k,v){map[k]=v},getHeader(k){return map[k]},status(n){this.code=n;return this},
   json(v){this.body=v},end(){},cookies(){return [map['Set-Cookie']||[]].flat()},
   pending(){return this.cookies().find(x=>x.startsWith('__Host-sage-step='))?.split(';')[0]}};
 }
 state.call=async(action,cookie='',data={})=>{
  const res=response();
  await api({method:'POST',headers:{...headers,cookie},body:{action,...data}},res);
  assert.equal(res.getHeader('Cache-Control'),'no-store');
  assert(!JSON.stringify(res.body).includes('private-refresh'));
  assert(!JSON.stringify(res.body).includes('fixture.'));
  return res;
 };
 state.begin=()=>state.call('login','',{username:'emberqa',password:'mock current password'});
 state.founder=async()=>{
  const res=response();
  await require('../api/founder.js')({method:'POST',headers,body:{action:'login',email:'owner@example.org',password:'fixture only'}},res);
  return res;
 };
 state.google=async()=>{
  user.email='oauth@example.org';
  const res=response();
  await google.callback({method:'GET',url:'/api/google-auth?code='+uid,headers:{...headers,cookie:'__Host-sage-google-verifier='+'A'.repeat(43)}},res);
  return res;
 };
 return state;
}
test('enrolled password login gets only a five-minute pending cookie',async t=>{
 const s=fixture(t),r=await s.begin();
 assert.equal(r.body.signedIn,false);assert.equal(r.body.mfaRequired,true);
 assert.match(r.cookies().find(x=>x.startsWith('__Host-sage-step=')),/Secure; HttpOnly; SameSite=Strict; Max-Age=300/);
 assert(!r.cookies().some(x=>x.startsWith('__Host-fusein=fixture.')));
 assert.equal((await s.call('state',r.pending())).code,401);
 const ok=await s.call('mfaLogin',r.pending(),{otp:'012345'});
 assert.equal(ok.code,200);assert.equal(ok.body.signedIn,true);
 assert(ok.cookies().some(x=>x.startsWith('__Host-fusein='+token('aal2'))));
 assert.equal(ok.pending(),'__Host-sage-step=');
});
test('confirmation needs matching user factor, service assurance and active membership',async t=>{
 const s=fixture(t),step=(await s.begin()).pending();
 const verify=extra=>s.call('mfaLogin',step,{otp:'012345',...extra});
 assert.equal((await verify({factor:uid})).code,400);
 assert.equal((await verify({otp:'123'})).code,400);
 assert(!s.calls.some(x=>x.endsWith('/challenge')));
 s.aal='aal1';assert.equal((await verify()).code,403);
 s.aal='aal2';s.allowed=false;assert.equal((await verify()).code,403);
 s.rate=false;assert.equal((await verify()).code,429);
});
test('expired, absent and cancelled verifications fail closed',async t=>{
 const s=fixture(t),step=(await s.begin()).pending();
 assert.equal((await s.call('mfaLogin')).code,401);
 const cancel=await s.call('mfaCancel',step);
 assert.equal(cancel.pending(),'__Host-sage-step=');
 assert(s.calls.some(x=>x.endsWith('/logout')));
 const now=Date.now();
 t.mock.method(Date,'now',()=>now+301000);
 assert.equal((await s.call('mfaPending',step)).code,401);
});
test('Google callback requests the same second step before any workspace cookie',async t=>{
 const s=fixture(t),r=await s.google();
 assert.equal(r.code,303);assert.equal(r.getHeader('Location'),'/app/?google=verify');
 assert(!r.cookies().some(x=>x.startsWith('__Host-fusein=fixture.')));
 assert.equal((await s.call('mfaPending',r.pending())).body.factors[0].id,fid);
 assert.equal((await s.call('mfaLogin',r.pending(),{otp:'123456'})).body.signedIn,true);
});
test('the release does not enable authenticator setup in previews',async t=>{
 const s=fixture(t);
 process.env.VERCEL_ENV='preview';
 const r=await s.call('mfaStatus','__Host-fusein='+token('aal2'));
 assert(!r.body.factors);assert(!s.calls.some(p=>p.endsWith('/user')));
});

test('a founder must complete the authenticator check before dashboard access',async t=>{
 const s=fixture(t);
 s.user.email='owner@example.org';
 const r=await s.founder();
 assert.equal(r.body.mfaRequired,true);
 assert(!r.cookies().some(x=>x.startsWith('__Host-fusein=fixture.')));
 const verify=()=>s.call('mfaLogin',r.pending(),{otp:'012345'});
 assert.equal((await verify()).code,403);
 s.admin=true;
 const done=await verify();
 assert.equal(done.body.founder,true);
 assert(done.cookies().some(x=>x.startsWith('__Host-fusein='+token('aal2'))&&x.includes('Max-Age=900')));
});
test('ordinary password and founder sign-in still work before enrolment',async t=>{
 const s=fixture(t);
 s.user.factors=[];
 const r=await s.begin();
 assert.equal(r.body.signedIn,true);
 assert.equal(r.body.mfaRequired,undefined);
 s.admin=true;
 assert.equal((await s.founder()).code,200);
});
test('production Google admission must succeed before the challenge',async t=>{
 const s=fixture(t);
 s.admission='existing';
 const r=await s.google();
 assert.equal(r.getHeader('Location'),'/app/?google=existing');
 assert.equal(r.pending(),undefined);
 assert(s.calls.some(p=>p.endsWith('/logout')));
});
test('lost membership prevents setup and a pending sign-in cannot enrol a device',async t=>{
 const s=fixture(t),r=await s.begin();
 const a=await s.call('mfaEnroll',r.pending(),{password:'mock'});
 assert.equal(a.code,401);
 s.allowed=false;
 assert.equal((await s.call('mfaStatus','__Host-fusein='+token('aal2'))).code,401);
 assert(!s.calls.some(p=>p.endsWith('/factors')));
});
