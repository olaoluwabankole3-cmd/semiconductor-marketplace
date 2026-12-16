const test=require('node:test'),assert=require('node:assert/strict');
const member=require('../api/member');
test('first profile submission and later optional profile edits',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let last;
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('/member_access'))return Response.json(true);
  last={url,body:init.body&&JSON.parse(init.body),method:init.method};
  return new Response(null,{status:201});
 });
 async function call(body,expected=200,cookie='__Host-fusein='+token){
  const req={method:'POST',headers:{cookie,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected);return res.data;
 }
 const basic={action:'profile',goal:'Explore',name:'Sample Member',headline:"I'm an AI engineer and full-stack developer",skills:'Physical design, RISC-V'};
 await call(basic);
 assert.ok(last.url.endsWith('/profiles'));
 assert.deepEqual(last.body,{id:uid,goal:basic.goal,name:basic.name,headline:basic.headline,skills:basic.skills});
 for(const goal of ['Design','Source','Learn','Teach','Hire','Careers','Supply']){
  await call({...basic,goal});
  assert.equal(last.body.goal,goal);
 }
 await call({...basic,bio:'My bio',location:'Lagos',availability:'Remote',website:'https://example.org'});
 assert.equal(last.body.bio,'My bio');
 await call({...basic,bio:'',location:'',availability:'',website:''});
 assert.equal(last.body.bio,'');
 assert.equal(last.body.website,'');
 for(const [field,value] of [['name',' '],['headline','ab'],['skills',''],['bio','x'.repeat(801)],['website','http://example.org']]){
  const result=await call({...basic,[field]:value},400);
  assert.match(result.message,new RegExp(field==='name'?'display name':field,'i'));
 }
});
