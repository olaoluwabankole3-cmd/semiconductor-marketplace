const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const google=require('../lib/google-auth.cjs');

function response(){
 const headers=new Map();
 return {headers,setHeader(name,value){headers.set(name,value);},getHeader(name){return headers.get(name);},
  status(code){this.code=code;return this;},json(body){this.body=body;},end(){}};
}

test('Google signup binds the callback to the browser and issues only an admitted member session',async t=>{
 const config={
  SAGE_GOOGLE_AUTH:'true',SAGE_GOOGLE_TEST_KEY:'1'.repeat(48),SAGE_GOOGLE_ORIGIN:'https://sage.example.com',SAGE_COHORT:'false',
  FUSEIN_SUPABASE_URL:'https://example.supabase.co',FUSEIN_PUBLISHABLE_KEY:'publishable',
  FUSEIN_RATE_SECRET:'local-test-gateway-value-unused-by-production'
 };
 const saved=Object.fromEntries(Object.keys(config).map(key=>[key,process.env[key]]));
 Object.assign(process.env,config);
 t.after(()=>Object.entries(saved).forEach(([key,value])=>{
  if(value===undefined)delete process.env[key];else process.env[key]=value;
 }));
 const host='sage.example.com';
 const req={headers:{host,'x-vercel-forwarded-for':'203.0.113.1'}};
 const authCode='d0fc368e-756c-41ba-92b3-79df9af40f2c';
 const callback={method:'GET',url:'/api/google-auth?code='+authCode,headers:{host}};
 const cfg=require('../lib/intake-server.cjs').config();
 const token='signed.member-access-token';
 let method='ok';
 let verifier;
 const paths=[];
 t.mock.method(global,'fetch',async (input,options)=>{
  const path=new URL(input).pathname;
  paths.push(path);
  if(path.endsWith('/gateway_rate')||path.endsWith('/member_access'))return Response.json(true);
  if(path.endsWith('/sage_google_admit')){
   assert.equal(options.headers.Authorization,'Bearer '+token);
   assert.match(JSON.parse(options.body).alias_email,/^em_[a-z0-9]{21}@members\.fusein\.invalid$/);
   return Response.json(method);
  }
  if(path.endsWith('/token')){
   assert.deepEqual(JSON.parse(options.body),{auth_code:authCode,code_verifier:verifier});
   return Response.json({access_token:token,expires_in:3600,user:{email:'person@example.com',email_confirmed_at:'now'},refresh_token:'private-refresh-token'});
  }
  if(path.endsWith('/logout'))return new Response(null,{status:204});
  throw Error('Unexpected route '+path);
 });
 const noConsent=response();
 await google.start(req,noConsent,cfg,{});
 assert.equal(noConsent.code,400);
 assert.deepEqual(paths,[]);

 const start=response();
 await google.start(req,start,cfg,{accepted:true});
 assert.equal(start.code,200);
 const setCookie=start.getHeader('Set-Cookie');
 assert.match(setCookie,/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/);
 const cookie=setCookie.split(';')[0];
 verifier=cookie.split('=')[1];
 const url=new URL(start.body.url);
 assert.equal(url.origin,cfg.u);
 assert.equal(url.searchParams.get('redirect_to'),config.SAGE_GOOGLE_ORIGIN+'/api/google-auth');
 assert.equal(url.searchParams.get('provider'),'google');
 assert.equal(url.searchParams.get('code_challenge_method'),'s256');
 assert.equal(url.searchParams.get('code_challenge'),createHash('sha256').update(verifier).digest('base64url'));

 const wrongBrowser=response();
 await google.callback(callback,wrongBrowser);
 assert.equal(wrongBrowser.getHeader('Location'),'/app/?google=retry');
 assert.ok(!paths.some(path=>path.endsWith('/token')));

 const good=response();
 await google.callback({...callback,headers:{host,cookie}},good);
 assert.equal(good.code,303);
 assert.equal(good.getHeader('Location'),'/app/');
 assert.deepEqual(good.getHeader('Set-Cookie'),[
  '__Host-fusein='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=3600',
  '__Host-sage-google-verifier=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0'
 ]);

 method='existing';
 const existing=response();
 await google.callback({...callback,headers:{host,cookie}},existing);
 assert.equal(existing.getHeader('Location'),'/app/?google=existing');
 assert.ok(!existing.getHeader('Set-Cookie').some(value=>value.startsWith('__Host-fusein=')));
 assert.equal(paths.at(-1),'/auth/v1/logout');

 process.env.SAGE_GOOGLE_AUTH='false';
 assert.equal(google.enabled(req),null);
 const publicStart=response();
 await google.start(req,publicStart,cfg,{accepted:true});
 assert.equal(publicStart.code,404);
 assert.equal(google.enabled(req,'2'.repeat(48)),null);
 assert.equal(google.enabled(req,config.SAGE_GOOGLE_TEST_KEY),config.SAGE_GOOGLE_ORIGIN);
 const testStart=response();
 await google.start(req,testStart,cfg,{accepted:true,googleTestKey:config.SAGE_GOOGLE_TEST_KEY});
 assert.equal(testStart.code,200);
 method='ok';
 const testCookie=testStart.getHeader('Set-Cookie').split(';')[0];
 verifier=testCookie.split('=')[1];
 const testCallback=response();
 await google.callback({...callback,headers:{host,cookie:testCookie}},testCallback);
 assert.equal(testCallback.getHeader('Location'),'/app/');

 process.env.SAGE_COHORT='true';
 assert.equal(google.enabled(req),null);
 const privateCohort=response();
 await google.callback({...callback,headers:{host,cookie}},privateCohort);
 assert.equal(privateCohort.getHeader('Location'),'/app/?google=unavailable');
});
