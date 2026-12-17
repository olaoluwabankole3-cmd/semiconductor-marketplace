const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {input,tracks}=require('../lib/study.cjs');
const id='00000000-0000-4000-8000-000000000009';
const admin=fs.readFileSync('assets/founder.js','utf8');
test('every invitation offers a matching task and enrollment requires a valid key and explicit consent',()=>{
 const ui=fs.readFileSync('app/work.js','utf8');
 const tasks=vm.runInNewContext('('+ui.split('const studyTasks=')[1].split('};')[0]+'})');
 const invitations=vm.runInNewContext('('+admin.split('const invitations=')[1].split('};')[0]+'})');
 assert.deepEqual(Object.keys(tasks).sort(),tracks.slice().sort());
 assert.deepEqual(Object.keys(invitations).sort(),tracks.slice().sort());
 const join={op:'join',invite:id,track:'Supply',consent:'yes'};
 for(const track of tracks)assert.equal(input({...join,track}).track,track);
 for(const invalid of [{track:'admin'},{invite:null},{consent:'no'},{invite:'123'},{consent:true},{op:'overview'},{op:'rotate'},{op:'pause'}])assert.equal(input({...join,...invalid}),null);
});
test('one bounded response with no caller-supplied identity or timestamps',()=>{
 const a={outcome:'Partial',device:'Tablet',ease:3,note:'Feedback'};
 assert.deepEqual(input({...a,op:'answer',member:id,answered_at:'false'}),a);
 for(const invalid of [{device:'unknown'},{ease:0},{ease:2.5},{ease:6},{outcome:'Done'}])assert.equal(input({...a,op:'answer',...invalid}),null);
 assert.throws(()=>input({...a,op:'answer',note:'x'.repeat(601)}));
 assert.deepEqual(input({op:'leave',member:id}),{});
});
test('investor summary counts respondents once and excludes private text, roles, devices and IDs',()=>{
 const summary=vm.runInNewContext('('+admin.slice(admin.indexOf('function studySummary'),admin.indexOf('function paintStudy'))+')');
 const empty=summary([]);assert.equal(empty.avg,null);assert.match(empty.text,/No responses yet/);
 const result=summary([{outcome:'Blocked',ease:1,track:'Source',device:'Tablet',note:'Private',member:id},{outcome:'Completed',ease:4},{outcome:'Partial',ease:4},{outcome:null}]);
 assert.equal(result.total,3);assert.equal(result.avg,'3.0');assert.equal(result.completed,1);assert.equal(result.blocked,1);assert.equal(result.partial,1);
 assert.match(result.text,/4 enrolled · 3 responded · 1 awaiting/);
 assert.doesNotMatch(result.text,/Private|Source|Tablet|0000-/);
});
test('member and founder routes isolate their study operations',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const token='header.'+Buffer.from(JSON.stringify({sub:id})).toString('base64url')+'.signature';
 let founder=false,allowed=true,posted;
 t.mock.method(global,'fetch',async(url,init)=>{
  const b=JSON.parse(init.body);
  if(url.endsWith('/member_access'))return Response.json(!b.admin_only||founder);
  assert.ok(url.endsWith('/sage_study'));posted=b;
  return Response.json(!allowed?null:founder?{results:[]}:{active:true,track:'Teach'});
 });
 async function check(handler,data,code){
  const req={method:'POST',headers:{cookie:'__Host-fusein='+token,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body:{action:'study',...data}};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await require('../api/'+handler)(req,res);assert.equal(res.code,code,JSON.stringify(res.data));
 }
 await check('member',{op:'overview'},400);await check('founder',{op:'overview'},401);
 const join={op:'join',track:'Teach',invite:id,consent:'yes'};
 await check('member',{...join,member:id},200);assert.equal(posted.payload.member,undefined);
 allowed=false;await check('member',join,409);allowed=true;
 founder=true;await check('founder',{op:'join'},400);
 await check('founder',{op:'pause',member:id},200);assert.deepEqual(posted,{op:'pause',payload:{}});
});
