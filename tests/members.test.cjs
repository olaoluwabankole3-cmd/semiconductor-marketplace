const test=require('node:test');
const assert=require('node:assert/strict');
const api=require('../api/founder.js');
const fs=require('node:fs');
test('member management requires a founder and restricts operations',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://example.supabase.co',FUSEIN_PUBLISHABLE_KEY:'test',FUSEIN_RATE_SECRET:'x'.repeat(32)});
 let founder=false,last,changed=true;
 t.mock.method(global,'fetch',async(url,opts)=>{
   const data=JSON.parse(opts.body);
   if(url.endsWith('/member_access')){
     assert.equal(data.admin_only,true);
     return Response.json(founder);
   }
   assert.ok(url.endsWith('/manage_members'));
   last=data;
   return Response.json(data.operation==='list'?Array.from({length:21},()=>({status:'Onboarded'})):{changed});
 });
 async function call(operation,code,address='',offset=0){
   const headers={origin:'https://test.example',host:'test.example','content-type':'application/json',cookie:'__Host-fusein='+'x'.repeat(40)};
   const res={setHeader(){},status(n){this.code=n;return this},json(d){this.data=d}};
   await api({method:'POST',headers,body:{action:'members',operation,address,offset,founder:true}},res);
   assert.equal(res.code,code);
   return res.data;
 }
 await call('list',401);assert.equal(last,undefined);
 founder=true;
 await call('invite',400,'broken');
 await call('list',400,'',-1);
 await call('promote',400,'test@example.invalid');
 await call('invite',200,' TEST@example.invalid ');
 assert.deepEqual(last,{operation:'invite',address:'test@example.invalid',skip_rows:0});
 const list=await call('list',200);
 assert.equal(list.members.length,20);assert.equal(list.more,true);
 changed=false;
 await call('revoke',409,'test@example.invalid');
});
test('founder UI references existing elements',()=>{
 const page=fs.readFileSync('founder/index.html','utf8');
 const script=fs.readFileSync('assets/founder.js','utf8');
 for(const [,id] of script.matchAll(/\$\("([^"]+)"\)/g))assert.ok(page.includes('id="'+id+'"'),id);
});
