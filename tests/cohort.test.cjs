const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const member=require('../api/member');
const founder=require('../api/founder');
const uid='00000000-0000-4000-8000-000000000001';
const project='00000000-0000-4000-8000-000000000002';
const session='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
function fixture(t){
 Object.assign(process.env,{SAGE_COHORT:'true',FUSEIN_SUPABASE_URL:'https://example.supabase.co',
  FUSEIN_PUBLISHABLE_KEY:'test',FUSEIN_RATE_SECRET:'s'.repeat(40)});
 const calls=[];
 const state={calls,admin:false};
 t.mock.method(global,'fetch',async(url,opts)=>{
  if(url.startsWith('https://api.pwnedpasswords.com/'))return new Response('F'.repeat(35)+':0');
  const body=JSON.parse(opts.body);
  calls.push({url,body});
  if(url.endsWith('/member_access'))return Response.json(!body.admin_only||state.admin);
  if(url.endsWith('/gateway_rate')||url.endsWith('/sage_issue_invite'))return Response.json(true);
  if(url.endsWith('/member-accounts'))return Response.json({ok:false},{status:403});
  if(url.endsWith('/sage_cohort')){
   assert.equal(opts.headers.Authorization,'Bearer '+session);
   if(state.publicRoute)return Response.json({publicRoute:true});
   return Response.json(body.op==='create'?{id:project}:body.op==='list'?[]:null);
  }
  if(url.endsWith('/sage_reputation')&&state.publicRoute)return Response.json({title:'Member portfolio'});
  throw Error('Unexpected public call');
 });
 state.call=async(handler,body,expected)=>{
  const req={method:'POST',body,headers:{host:'fixture.invalid',origin:'https://fixture.invalid',
   'content-type':'application/json','x-vercel-forwarded-for':'192.0.2.4',cookie:'__Host-fusein='+session}};
  const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(x){this.body=x}};
  await handler(req,res);assert.equal(res.code,expected);assert.equal(res['Cache-Control'],'no-store');
  return res.body;
 };
 return state;
}
test('cohort invitation issuance requires founder and persists only the digest',async t=>{
 const s=fixture(t),request={action:'issueCohortInvite'};
 await s.call(founder,request,401);
 assert(!s.calls.some(x=>x.url.endsWith('/sage_issue_invite')));
 s.admin=true;
 const {invitation}=await s.call(founder,request,200);
 assert.match(invitation,/^[a-f0-9]{32}$/);
 assert.deepEqual(s.calls.at(-1).body,{proof:hash(invitation)});
});
test('cohort signup rejects missing codes and forwards only a digest',async t=>{
 const s=fixture(t),data={action:'register',username:'testjoin',accepted:true,password:'a test password 123'};
 await s.call(member,data,403);
 assert.equal(s.calls.length,0);
 const invitation='1'.repeat(32);
 await s.call(member,{...data,invitation},403);
 assert.equal(s.calls.at(-1).body.invitation,hash(invitation));
 assert(!JSON.stringify(s.calls).includes(invitation));
});
test('cohort publication and discovery never fall back to public entries',async t=>{
 const s=fixture(t);
 const details='Test the inverted mute input.';
 await s.call(member,{action:'publishLogic',key:'alarm',gates:[['NOT','B'],['AND','A','G1']],details},200);
 assert.equal(s.calls.at(-1).body.op,'create');
 await s.call(member,{action:'publish',kind:'Portfolio',title:'Example',details,link:''},200);
 assert.equal(s.calls.at(-1).body.op,'create');
 await s.call(member,{action:'passport',id:uid},200);
 await s.call(member,{action:'explorer'},200);
 await s.call(member,{action:'projectAccess',op:'add',id:project,peer:uid},403);
 await s.call(member,{action:'reputation',op:'project',id:project},409);
 assert(!s.calls.some(x=>/entries|sage_reputation/.test(x.url)));
});
test('main keeps normal signup and routes only circuit projects privately',async t=>{
 const s=fixture(t);
 process.env.SAGE_COHORT='false';process.env.SAGE_PRIVATE_CIRCUITS='true';
 t.after(()=>{delete process.env.SAGE_PRIVATE_CIRCUITS;delete process.env.SAGE_COHORT});
 await s.call(member,{action:'publishLogic',key:'alarm',gates:[['NOT','B'],['AND','A','G1']],details:'My logic design',projectName:'Interlock'},200);
 assert.equal(s.calls.at(-1).body.payload.projectName,'Interlock');
 assert(s.calls.at(-1).url.endsWith('/sage_cohort'));
 await s.call(member,{action:'reputation',op:'project',id:project},409);
 assert(!s.calls.some(x=>x.url.endsWith('/sage_reputation')));
 s.publicRoute=true;
 const item=await s.call(member,{action:'reputation',op:'project',id:project},200);
 assert.equal(item.title,'Member portfolio');
 await s.call(member,{action:'publish',kind:'Portfolio',snippet:'SAGE/1 alarm',link:''},400);
 await s.call(member,{action:'register',username:'normalmember',password:'Unique-Example-0005!',accepted:true},503);
 assert(s.calls.at(-1).url.endsWith('/member-accounts'));
 assert(!Object.hasOwn(s.calls.at(-1).body,'invitation'));
});
