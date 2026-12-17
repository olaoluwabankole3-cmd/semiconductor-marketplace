const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const member=require('../api/member');
test('history and project API validates ownership boundaries and field types',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let last,allowed=true;
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('/member_access'))return Response.json(true);
  last={url,body:init.body&&JSON.parse(init.body),method:init.method};
  if(url.endsWith('edit_portfolio'))return Response.json(allowed);
  return Response.json(allowed?[{id}]:[]);
 });
 async function call(body,expected=200,cookie='__Host-fusein='+token){
  const req={method:'POST',headers:{cookie,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected);return res.data;
 }
 const record={action:'historySave',member:id,category:'Education',position:'Electrical Engineering',organization:'Test University',started:'2021',ended:'2025'};
 await call(record,401,'');
 for(const bad of [{started:'2010.1'},{ended:'2019'},{position:''},{category:'unrelated'},{evidence:'https://a:b@example.org'},{evidence:'javascript:foo'}])await call({...record,...bad},400);
 await call(record);assert.equal(last.method,'POST');assert.equal(last.body.member,undefined);
 await call({...record,id});assert.equal(last.method,'PATCH');assert.ok(last.url.endsWith('member=eq.'+uid));
 await call({action:'historyDelete',id});assert.equal(last.method,'DELETE');assert.ok(last.url.endsWith('member=eq.'+uid));
 allowed=false;await call({action:'historyDelete',id},404);
 const project={action:'projectEdit',id,title:'Chip design',details:'Board validation',tooling:'RTL',owner:id};
 await call(project,404);allowed=true;await call(project);
 assert.equal(last.body.tools_text,'RTL');assert.equal(last.body.owner,undefined);
 await call({...project,link:'http://insecure.com'},400);
 await call({...project,action:'publish',kind:'Portfolio',link:'',company:'yes',snippet:'wire clk;'});
 assert.equal(last.body.company,null);assert.equal(last.body.snippet,'wire clk;');
});
test('profile deep link resolves after sign-in and member-provided markup remains inert',async()=>{
 const src=fs.readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
 const nodes={},document={querySelector:s=>nodes[s]??={close(){},showModal(){}},addEventListener(){}};
 const id='00000000-0000-4000-8000-000000000002';
 await vm.runInNewContext(src+`
 (async()=>{
  api=async(a,b)=>{
   if(a==='state')return {uid:'own',profile:{name:'Test',skills:'Test'}};
   if(a==='person'){assert.equal(b.id,id);return {profile:{id,name:'Other',skills:'RTL',discipline:'<script>'}};}
   return {rows:[{owner:id,title:'Title',details:'<script>',snippet:'<script>',outcome:'<script>'}],background:[{category:'Experience',position:'<script>',organization:'Company',started:2000}]};
  };
  await start();assert.equal(person,id);assert.match(view.innerHTML,/Company/);
  assert.doesNotMatch(view.innerHTML,/<script>|historyAdd|projectEditor/);
  await act('shareProfile',id);assert.ok($('#editor').innerHTML.includes('/app/?member='+id));
 })()`,{document,URLSearchParams,id,location:{origin:'https://demo.test',search:'?member='+id,pathname:'/app/'},history:{replaceState(){}},window:{addEventListener(){},scrollTo(){}},assert});
});
