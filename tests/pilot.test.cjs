const test=require('node:test'),assert=require('node:assert/strict');
const member=require('../api/member');
test('private library and notification routes bind writes to the signed-in member',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let last;
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('/member_access'))return Response.json(true);
  last={url,body:init.body&&JSON.parse(init.body),method:init.method};
  return Response.json(url.endsWith('/member_center')?{events:[],library:{hdl:'Saved'}}:{});
 });
 async function call(body,expected=200,cookie='__Host-fusein='+token){
  const req={method:'POST',headers:{cookie,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected);return res.data;
 }
 await call({action:'updates'},401,'');
 await call({action:'library',id:'foreign',status:'Saved'},400);
 await call({action:'library',id:'hdl',status:'Done',member:'other'});
 assert.deepEqual(last.body,{member:uid,resource:'hdl',status:'Done'});
 await call({action:'library',id:'hdl',status:'Remove'});
 assert.equal(last.method,'DELETE');assert.ok(last.url.includes(uid));
 await call({action:'seen',asof:'bad'},400);
 await call({action:'seen',asof:'2026-10-01T00:00:00Z'});
 assert.equal(last.body.until_at,'2026-10-01T00:00:00Z');
 assert.equal((await call({action:'updates'})).library.hdl,'Saved');
});
