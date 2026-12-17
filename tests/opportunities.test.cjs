const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {attributes,tracks}=require('../lib/opportunities.cjs');
const member=require('../api/member');
test('optional fields are limited to the correct section and match the client and migration',()=>{
 assert.deepEqual(attributes('Post',{track_note:'unrelated'}),{});
 assert.throws(()=>attributes('Academy',{track_type:'Internship'}));
 assert.throws(()=>attributes('Careers',{track_mode:'Prototype'}));
 assert.throws(()=>attributes('Industry',{track_note:'x'.repeat(241)}));
 const sql=fs.readFileSync('database/opportunities.sql','utf8');
 const client=fs.readFileSync('app/work.js','utf8').split('const trackOptions = ')[1].split(';')[0];
 assert.deepEqual(JSON.parse(JSON.stringify(vm.runInNewContext('('+client+')'))),tracks);
 for(const [kind,[types,modes]] of Object.entries(tracks)){
  for(const value of types.concat(modes))assert.ok(sql.includes("'"+value+"'"));
  assert.equal(attributes(kind,{}).track_type,'');
 }
});
test('real API query uses authenticated ID, inner joins and private activity including closed opportunities',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let params,posted;
 t.mock.method(global,'fetch',async(url,init)=>{
   if(url.endsWith('/member_access'))return Response.json(true);
   if(url.includes('entries?'))params=new URL(url).searchParams;
   if(url.endsWith('/entries'))posted=JSON.parse(init.body);
   return Response.json([]);
 });
 async function call(body,expected=200){
  const req={method:'POST',headers:{cookie:'__Host-fusein='+token,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected,JSON.stringify(res.data));
 }
 for(const [view,shelf,join,person] of [['Industry','saved','tracking','member'],['Academy','activity','course_progress','member'],['Careers','activity','proposals','sender'],['Industry','activity','proposals','sender']]){
  await call({action:'browse',view,shelf,sender:'other',member:'other'});
  assert.equal(params.get(join+'.'+person),'eq.'+uid);
  assert.ok(params.get('select').includes(join+'!inner('));
  assert.equal(params.get('closed'),null);
  assert.equal(params.get('kind'),'eq.'+view);
 }
 await call({action:'browse',view:'Careers',track_mode:'Remote',search:'India'});
 assert.equal(params.get('track_mode'),'eq.Remote');
 assert.ok(params.get('or').includes('track_place.ilike.*India*'));
 assert.equal(params.get('closed'),'eq.false');
 await call({action:'browse',view:'Industry',track_type:'Packaging',track_mode:'Prototype'});
 assert.ok(params.get('and').includes('track_type.eq.Packaging'));
 await call({action:'browse',view:'Academy',courses:true});
 assert.equal(params.get('lesson_count'),'gt.0');
 const role={action:'publish',kind:'Careers',title:'Verification engineer',details:'Verify an SPI bus',track_type:'Internship',track_mode:'Remote',track_place:'  Global ',link:''};
 await call({...role,track_mode:'Bad'},400);await call(role);
 assert.equal(posted.track_place,'Global');assert.equal(posted.track_type,'Internship');
});
test('tour keeps saved roles separate from applications and isolates courses and enquiries',async()=>{
 const window={};vm.runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window});
 const api=window.sampleWorkspace;
 const rows=async(view,shelf='activity',extra={})=>(await api('browse',{view,shelf,offset:0,...extra})).rows;
 assert.equal((await rows('Careers')).length,0);
 assert.equal((await rows('Careers','saved'))[0].id,'role');
 await api('reply',{id:'role',message:'I am interested in this role.'});
 assert.equal((await rows('Careers'))[0].proposals[0].stage,'New');
 assert.equal((await rows('Industry')).length,0);
 await api('reply',{id:'probe',message:'Request quote for samples.'});
 assert.equal((await rows('Industry'))[0].id,'probe');
 await api('track',{id:'lab',status:'Evaluating'});
 assert.equal((await rows('Industry','saved',{track_type:'Packaging'}))[0].id,'lab');
 await api('lesson',{id:'class',step:-1});await api('lesson',{id:'class',step:0});
 assert.equal((await rows('Academy'))[0].course_progress[0].done,1);
 assert.equal((await rows('Academy','activity',{track_type:'Advanced'})).length,0);
});
