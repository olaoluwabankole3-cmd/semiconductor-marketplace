const test=require('node:test'),assert=require('node:assert/strict');
const member=require('../api/member'),founder=require('../api/founder');
const uid='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';
const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
function setup(t){
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const state={admin:false,allow:true,valid:true,quota:true,calls:[]};
 t.mock.method(global,'fetch',async(url,init)=>{
  const body=init.body&&JSON.parse(init.body);
  if(url.endsWith('/member_access'))return Response.json(state.valid&&(!body.admin_only||state.admin));
  if(url.endsWith('/gateway_rate'))return Response.json(state.quota);
  state.calls.push({url,body});
  if(url.includes('/logout?'))return new Response(null,{status:state.allow?204:503});
  if(url.includes('/member_requests?'))return Response.json([{reported_entry:id},{topic:'Feedback'}]);
  if(url.includes('/entries?'))return Response.json([{id,title:'Sample',closed:false}]);
  return Response.json(state.allow);
 });
 state.call=async(handler,body,expected)=>{
  const req={method:'POST',headers:{cookie:'__Host-fusein='+token,host:'demo.test',origin:'https://demo.test','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.1'},body};
  const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(b){this.data=b}};
  await handler(req,res);assert.equal(res.code,expected,JSON.stringify(res.data));
  assert.equal(res['Cache-Control'],'no-store');return res;
 };
 return state;
}
test('handover validates engineering files and binds downloads to the requested proposal',async t=>{
 const s=setup(t),prior=process.env.SAGE_HANDOVER;
 t.after(()=>{if(prior===undefined)delete process.env.SAGE_HANDOVER;else process.env.SAGE_HANDOVER=prior});
 const data=Buffer.from('module example; endmodule').toString('base64');
 const delivery={action:'project',id,expected:0,operation:'submit',note:'Test version',file:{name:'example.sv',data}};
 process.env.SAGE_HANDOVER='false';
 await s.call(member,delivery,400);
 process.env.SAGE_HANDOVER='true';
 for(const file of [{name:'../example.sv',data},{name:'run.exe',data},{name:'empty.txt',data:''},
  {name:'binary.v',data:'AA=='},{name:'bad.v',data:'/w=='},{name:'large.mem',data:Buffer.alloc(98305,65).toString('base64')}])
  await s.call(member,{...delivery,file},400);
 await s.call(member,{...delivery,operation:'approve'},400);
 assert.equal(s.calls.length,0);
 await s.call(member,delivery,200);
 assert.deepEqual(s.calls[0].body,{bid:id,op:'submit',params:{step:0,note:delivery.note,name:'example.sv',data}});
 s.allow=false;
 await s.call(member,{action:'downloadDelivery',id,file:uid},404);
 assert.deepEqual(s.calls.at(-1).body,{bid:id,op:'download',params:{file:uid}});
});
test('global sign-out needs an active member and only clears the cookie on confirmation',async t=>{
 const s=setup(t),body={action:'logoutAll'};
 s.valid=false;await s.call(member,body,401);assert.equal(s.calls.length,0);
 s.valid=true;s.allow=false;assert.equal((await s.call(member,body,503))['Set-Cookie'],undefined);
 s.allow=true;assert.match((await s.call(member,body,200))['Set-Cookie'],/Max-Age=0/);
 assert.match(s.calls.at(-1).url,/logout\?scope=global$/);
 await s.call(member,{action:'logout'},200);assert.match(s.calls.at(-1).url,/logout\?scope=local$/);
});
test('reports bind a validated item and reason, enforce rate limits and ignore supplied identity',async t=>{
 const s=setup(t),body={action:'reportEntry',message:'Please review this',id,owner:'spoof'};
 await s.call(member,{...body,id:'bad'},400);
 await s.call(member,{...body,message:'x'},400);
 s.quota=false;await s.call(member,body,429);assert.equal(s.calls.length,0);
 s.quota=true;await s.call(member,body,200);
 assert.deepEqual(s.calls[0].body,{target:id,reason:body.message});
 s.allow=false;await s.call(member,body,400);
});
test('only founders review tickets and decisions reference the ticket, never a supplied post ID',async t=>{
 const s=setup(t),body={action:'reviewEntry',ticket:uid,id,hold:true};
 await s.call(founder,body,401);assert.equal(s.calls.length,0);
 s.admin=true;
 await s.call(founder,{...body,hold:'false'},400);
 await s.call(founder,body,200);assert.deepEqual(s.calls[0].body,{ticket:uid,hold:true});
 s.allow=false;await s.call(founder,{...body,hold:false},409);
 const {data}=await s.call(founder,{action:'tickets'},200);
 assert.equal(data.items[0].entry.id,id);assert.equal(data.items[1].entry,undefined);
 assert.ok(s.calls.at(-1).url.endsWith('id=in.('+id+')'));
});
test('member and tour routes deny unused hardware, preserve frame restrictions and isolate tour',()=>{
 for(const rule of require('../vercel.json').headers){
  const policy=Object.fromEntries(rule.headers.map(h=>[h.key,h.value]));
  assert.match(policy['Permissions-Policy'],/microphone=\(\)/);
  assert.match(policy['Content-Security-Policy'],/frame-ancestors 'none'/);
  if(rule.source.startsWith('/tour'))assert.match(policy['Content-Security-Policy'],/connect-src 'none'/);
 }
});
test('mission checks run on server and ignore forged ownership and results',async t=>{
 const s=setup(t),body={action:'publishLogic',owner:id,key:'alarm',outcome:'fake',details:'Invert the mute pin first',gates:[['AND','A','B']]};
 await s.call(member,body,400);assert.equal(s.calls.length,0);
 body.gates=[['NOT','B'],['AND','A','G1']];
 s.quota=false;await s.call(member,body,429);
 s.quota=true;await s.call(member,body,200);
 const {body:row}=s.calls.at(-1);
 assert.equal(row.owner,undefined);assert.match(row.outcome,/4\/4/);assert.equal(row.kind,'Portfolio');
 await s.call(member,{action:'passport',id,skip:-1},400);
 await s.call(member,{action:'passport',id,skip:0},200);
 assert.ok(s.calls.at(-1).url.includes('owner=eq.'+id));
});
test('competition routes reject unauthenticated and forged entries',async t=>{
 const s=setup(t),body={action:'arena',op:'enter',room:'sum',project:id};
 s.valid=false;await s.call(member,body,401);
 s.valid=true;await s.call(member,{...body,partner:id},400);
 await s.call(member,{...body,room:'bad'},400);
 await s.call(member,{...body,op:'host',offer:'cash',task:'sum'},400);
 await s.call(member,body,400);
 assert.ok(!s.calls.some(r=>r.url.includes('rpc/sage_logic_arena')));
});
test('peer review checks session, project revision, consent, note and quota',async t=>{
 const s=setup(t),body={action:'reputation',op:'write',id,version:uid,skill:'Digital logic',note:'The design handles every input combination.',endorsed:false,reviewer:uid};
 s.valid=false;await s.call(member,body,401);
 s.valid=true;
 for(const bad of [{skill:'Unknown'},{version:null},{note:'Nice'},{endorsed:'true'},{id:[]},{skip:-1}])await s.call(member,{...body,...bad},400);
 s.quota=false;await s.call(member,body,429);
 s.quota=true;await s.call(member,body,200);
 assert.deepEqual(s.calls.at(-1).body,{op:'write',target:id,version_id:uid,topic:'Digital logic',feedback:body.note,support:false,skip_rows:0});
});
test('specialist badge requires breadth of work and independent accounts',()=>{
 const {badge}=require('../lib/reputation.cjs');
 assert.equal(badge({peers:1,projects:6}),false);
 assert.equal(badge({peers:6,projects:1}),false);
 assert.equal(badge({peers:2,projects:2}),true);
});
test('private design API requires a session, explicit version and a valid feed-forward circuit',async t=>{
 const s=setup(t),body={action:'design',op:'save',id,revision:3,key:'alarm',gates:[['NOT','B']],content:'Invert mute',owner:uid};
 s.valid=false;await s.call(member,body,401);s.valid=true;
 for(const bad of [{revision:0},{revision:undefined},{gates:[['AND','G1','A']]},{key:'fake'},{op:'invite',peer:'missing'},{op:'publish'},{content:'  '}])await s.call(member,{...body,...bad},400);
 s.quota=false;await s.call(member,body,429);
 s.quota=true;await s.call(member,body,200);
 assert.deepEqual(s.calls.at(-1).body,{op:'save',rid:id,peer:null,revision:3,task_key:'alarm',content:'Invert mute',circuit:body.gates,skip_rows:0});
});
test('invitation identity and membership state cannot be supplied by a client',async t=>{
 const s=setup(t);await s.call(member,{action:'design',op:'accept',id,peer:uid,accepted:true,owner:uid},200);
 assert.deepEqual(s.calls.at(-1).body,{op:'accept',rid:id,peer:null,revision:null,task_key:null,content:null,circuit:null,skip_rows:0});
});
test('company invitations enforce roles, authentication, limits and server identity',async t=>{
 const s=setup(t),body={action:'organization',op:'invite',id,role:'Engineer',unit:'Design',owner:uid};
 s.valid=false;await s.call(member,body,401);s.valid=true;
 for(const bad of [{role:'Manager'},{unit:'unknown'},{id:null},{op:'escalate'}])await s.call(member,{...body,...bad},400);
 s.quota=false;await s.call(member,body,429);s.quota=true;
 await s.call(member,body,200);
 assert.deepEqual(s.calls.at(-1).body,{op:'invite',target:id,unit_name:'Design',job_name:'Engineer',details:null,task_key:null,ver:null});
});
test('company approval replays stored gates and ignores caller supplied results',async()=>{
 const {handle}=require('../lib/organizations.cjs'),c=require('../lib/intake-server.cjs');
 const body={op:'decide',id,revision:2,note:'Checked all cases',verdict:'Approved',passed:true};
 let canReview=true,gates=[['AND','A','B']],writes=0;
 const db=async(path,method,data)=>{
  if(path==='rpc/sage_design')return {org:{canReview},task:'alarm',gates};
  assert.equal(data.ver,2);writes++;return {};
 };
 const check=()=>handle(body,db,c,null,null,()=>200,n=>n);
 assert.equal(await check(),409);assert.equal(writes,0);
 gates=[['NOT','B'],['AND','G1','A']];canReview=false;assert.equal(await check(),409);
 canReview=true;assert.equal(await check(),200);assert.equal(writes,1);
});
test('plan accepts explicit opt-in only and keeps identity, dates and founder access server-side',async t=>{
 const s=setup(t),b={action:'plan',op:'start',company:id,expires:'2099-01-01'};
 await s.call(member,b,400);
 await s.call(member,{...b,confirm:true},200);
 assert.deepEqual(s.calls.at(-1).body,{op:'start'});
 await s.call(member,{action:'plan',op:'metrics'},400);
 await s.call(founder,{action:'planMetrics'},401);
 s.admin=true;await s.call(founder,{action:'planMetrics',op:'start'},200);
 assert.deepEqual(s.calls.at(-1).body,{op:'metrics'});
 s.allow=false;await s.call(member,{action:'plan',op:'report'},403);
});
test('review export accepts only known departments and integer counts',()=>{
 const {summarize}=require('../app/plans.js');
 const rows=['Design','Research','Systems','Verification'].map(unit=>({unit,projects:2,engineers:3,reviewers:1,revisions:3,pending:1,changes:0,approved:1}));
 const {totals,csv}=summarize(rows);
 assert.equal(totals.pending,4);assert.match(csv,/Design,3,1,2,3,1,0,1/);
 rows[0].changes='=1';assert.throws(()=>summarize(rows));
 rows[0].changes=0;rows[0].unit='=1';assert.throws(()=>summarize(rows));
});
test('trial throttling protects reports and changes independently while state stays available',async t=>{
 const s=setup(t);s.quota=false;
 for(const op of ['report','start','interest'])await s.call(member,{action:'plan',op,confirm:true},429);
 assert.equal(s.calls.length,0);
 await s.call(member,{action:'plan',op:'state'},200);
});
test('accept JSON with charset but reject media type lookalikes and block upstream redirects',async t=>{
 const c=require('../lib/intake-server.cjs');
 const parse=type=>c.body({headers:{'content-type':type},body:'{"ok":true}'});
 assert.deepEqual(parse('application/json; charset=UTF-8'),{ok:true});
 assert.throws(()=>parse('application/jsonp'));
 t.mock.method(global,'fetch',async(url,init)=>{
  assert.equal(init.redirect,'error');return Response.json(true);
 });
 await c.request({u:'https://demo.supabase.co',anon:'test',salt:'test'},'/rest/v1/rpc/member_access');
});

test('local logout clears the cookie but never claims a failed revocation succeeded',async t=>{
 const s=setup(t);
 s.allow=false;
 const r=await s.call(member,{action:'logout'},503);
 assert.match(r['Set-Cookie'],/Max-Age=0/);
 assert.equal(r.data.localSignOut,true);
 assert.match(r.data.message,/could not confirm/i);
 assert.equal(s.calls.length,2);
});
test('local logout retries a dropped connection once',async t=>{
 const s=setup(t);
 let attempts=0;
 t.mock.method(global,'fetch',async url=>{
  assert.match(url,/logout\?scope=local$/);
  if(++attempts===1)throw new TypeError('fetch failed');
  return new Response(null,{status:204});
 });
 const r=await s.call(member,{action:'logout'},200);
 assert.equal(attempts,2);
 assert.match(r['Set-Cookie'],/Max-Age=0/);
});
