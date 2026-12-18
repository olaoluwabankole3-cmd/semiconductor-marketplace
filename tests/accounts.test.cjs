const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../api/member');
test('signup, handle sign-in, recovery and protected founder separation',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://example.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 let edge,identity,rate=true;
 t.mock.method(global,'fetch',async (url,init)=>{
   if(url.startsWith('https://api.pwnedpasswords.com/range/'))return new Response('F'.repeat(35)+':5');
   const b=JSON.parse(init.body);
   if(url.endsWith('/gateway_rate'))return Response.json(rate);
   if(url.endsWith('/activation_allowed'))return Response.json(b.address==='existing@example.org');
   if(url.endsWith('/member-accounts')){
     assert.equal(init.headers['x-fusein-server'].length,40);
     assert.equal(b.founder,undefined);edge=b;return Response.json({ok:true});
   }
   if(url.includes('/token?')){
     identity=b.email;
     return Response.json({user:{email_confirmed_at:'2026'},access_token:'x'.repeat(120),expires_in:3600});
   }
   if(url.endsWith('member_access'))return Response.json(!b.admin_only);
   throw Error('unexpected call');
 });
 async function call(action,data,expected){
   const req={method:'POST',headers:{host:'test.example',origin:'https://test.example','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'},body:{action,...data}};
   const res={setHeader(k,v){this[k]=v},status(n){this.statusCode=n;return this},json(x){this.body=x}};
   await api(req,res);assert.equal(res.statusCode,expected);
   if(expected===200)assert.match(res['Set-Cookie'],/Secure; HttpOnly; SameSite=Strict/);
   return res.body;
 }
 const b={username:'User_123',password:'random-fixture-password',accepted:true,founder:true};
 await call('register',{...b,accepted:false},400);
 await call('register',{...b,username:'founder'},409);
 await call('register',{...b,username:'u@@example.org'},400);
 await call('register',{...b,password:'too short'},400);
 for(const password of ['Password1234','abcabcabcabc','123456789012','            '])
  await call('register',{...b,password},400);
 const signup=await call('register',b,200);
 assert.equal(identity,'user_123@members.fusein.invalid');
 assert.equal(signup.signedIn,true);
 assert.match(signup.recovery,/^([0-9a-f]{5}-){7}[0-9a-f]{5}$/);
 const initial=edge.digest;
 assert.equal(initial.length,64);
 await call('recover',{...b,code:'oops'},400);
 const reset=await call('recover',{...b,code:signup.recovery},200);
 assert.equal(edge.previous,initial);assert.notEqual(edge.digest,initial);
 assert.notEqual(signup.recovery,reset.recovery);
 await call('login',{email:'existing@example.org',password:'example'},200);
 assert.equal(identity,'existing@example.org');
 const mail={email:' Ada+Lab@Example.org ',password:b.password,accepted:true};
 const created=await call('register',mail,200);
 const alias=edge.username;
 assert.match(alias,/^em_[a-z0-9]{21}$/);
 assert.equal(identity,alias+'@members.fusein.invalid');
 assert.equal(edge.email,undefined);
 const originalDigest=edge.digest;
 await call('login',{email:'ada+lab@example.org',password:b.password},200);
 assert.equal(identity,alias+'@members.fusein.invalid');
 await call('recover',{...mail,code:created.recovery},200);
 assert.equal(edge.username,alias);
 assert.equal(edge.previous,originalDigest);
 assert.notEqual(edge.digest,originalDigest);
 await call('register',{...b,username:alias},400);
 await call('register',{...b,username:identity},400);
 await call('register',{...b,username:'existing@example.org'},409);
 await call('recover',{...b,username:'existing@example.org',code:created.recovery},400);
 for(const username of ['bad@','@example.com','a@.org','a@no dot.com','a@-example.org','x'.repeat(65)+'@example.org'])await call('register',{...b,username},400);
 rate=false;await call('register',b,429);
});
