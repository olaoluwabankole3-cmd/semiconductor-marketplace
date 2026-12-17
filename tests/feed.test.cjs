const test=require('node:test'),assert=require('node:assert/strict');
const {media,attach}=require('../lib/feed.cjs');
test('post image size, description, type and code bounds',()=>{
 const src='data:image/jpeg;base64,'+'/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAACAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
 assert.equal(media({illustration:src,alt_text:'Waveform'}).illustration,src);
 for(const b of [{snippet:'x'.repeat(3001)},{illustration:src},{illustration:src+'!',alt_text:'a'},{illustration:'data:image/svg+xml;base64,AAAA',alt_text:'a'},{illustration:'a'.repeat(120001),alt_text:'a'}])assert.throws(()=>media(b));
});
test('missing sources are safe and nearby replies are resolved in one query',async()=>{
 const rows=[{parent_id:'1'},{parent_id:'1'},{parent_id:'2'}];
 await attach(rows,'parent_id','discussion','body',async path=>{
   assert.equal(path,'discussion?select=id,body&id=in.(1,2)');
   return [{id:'1',body:'example'}];
 });
 assert.equal(rows[1].context.body,'example');assert.equal(rows[2].context,null);
});
test('member endpoint scopes reactions, validates parents and ignores forged attribution',async t=>{
 const member=require('../api/member');
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let last;
 t.mock.method(global,'fetch',async(url,init)=>{
  last={url,body:init.body&&JSON.parse(init.body),method:init.method};
  return Response.json(true);
 });
 async function call(body,expected=200){
  const req={method:'POST',headers:{cookie:'__Host-fusein='+token,host:'demo.test',origin:'https://demo.test','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected);
 }
 await call({action:'react',id,reaction:'Other'},400);
 await call({action:'react',id,reaction:'Helpful',replace:true,member:id});
 assert.ok(last.url.endsWith('member=eq.'+uid));assert.deepEqual(last.body,{reaction:'Helpful'});
 await call({action:'comment',id,parent:'bad',message:'test'},400);
 await call({action:'comment',id,parent:uid,message:'test'});
 assert.deepEqual(last.body,{entry:id,parent_id:uid,body:'test'});
 await call({action:'repost',id,message:'Original commentary',owner:id});
 assert.deepEqual(last.body,{kind:'Post',title:'Reposted a discussion',details:'Original commentary',repost_of:id});
 await call({action:'publish',kind:'Post',title:'Test',details:'A sample technical post',link:'',illustration:'https://example.com'},400);
});
