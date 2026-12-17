const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const member=require('../api/member');
const src=fs.readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
test('relevant news is promoted without losing source indices or burying newer coverage',()=>{
 const document={querySelector:()=>({}),addEventListener(){}};
 vm.runInNewContext(src+`
 const user={skills:'RTL, AI',discipline:'Verification'};
 const list=[
 {title:'Supply chain outlook',topic:'Industry',date:'2026-12-17'},
 {title:'RTL simulation',topic:'Design',date:'2026-12-16'},
 {title:'FPGA boards',topic:'Design',date:'2026-12-15'},
 {title:'RTL waveforms',topic:'Design',date:'2026-10-01'}];
 const ranked=rankedNews(list,user);
 assert.equal(ranked[0].index,1);assert.equal(ranked[0].reason,'RTL');
 assert.equal(ranked.at(-1).index,3);
 assert.equal(ranked.find(i=>i.index===0).reason,'');
 assert.equal(ranked.find(i=>i.index===2).reason,'Verification');
 assert.equal(rankedNews(list,user,true)[0].index,0);
 assert.equal(list[0].title,'Supply chain outlook');
 me={uid:'user',profile:user};
 const html=discovery({people:[{id:'p',name:'<script>',headline:'Analog',reason:'<script>'}],picks:[{title:'<script>',kind:'Careers',id:'e'}]});
 assert.doesNotMatch(html,/<script>/);assert.match(html,/data-action="follow"/);
 `,{document,window:{addEventListener(){}},assert});
});
test('ranked home reorders only authorized rows and honors page, filter and fallback boundaries',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let count=0,fail=false,query;
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('/member_access'))return Response.json(true);
  if(url.endsWith('/sage_discover')){
   count++;assert.deepEqual(JSON.parse(init.body),{skip_rows:12});
   if(fail)return Response.json({}, {status:503});
   return Response.json({page:[{id:'b',reason:'Matches RTL'},{id:'missing'},{id:'a'}],people:[],picks:[]});
  }
  if(url.includes('/entries?')){query=new URL(url).searchParams;return Response.json([{id:'a'},{id:'b'}]);}
  return Response.json({});
 });
 async function browse(extra={}){
  const req={method:'POST',headers:{cookie:'__Host-fusein='+token,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body:{action:'browse',view:'Home',personalized:true,offset:12,...extra}};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,200);return res.data;
 }
 const first=await browse();
 assert.deepEqual(first.rows.map(r=>r.id),['b','a']);assert.equal(first.rows[0].reason,'Matches RTL');
 assert.equal(query.get('offset'),'0');assert.equal(query.get('id'),'in.(b,missing,a)');
 for(const choice of [{personalized:false},{mine:true},{following:true},{search:'UVM'},{entryId:uid}])assert.equal((await browse(choice)).rows[0].id,'a');
 assert.equal(count,1);
 fail=true;const fallback=await browse();assert.equal(fallback.spotlight.fallback,true);
 assert.equal(query.get('offset'),'12');assert.equal(query.get('id'),null);
});
test('tour discovery updates when a member follows or blocks someone',async()=>{
 const window={};vm.runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window});
 const api=window.sampleWorkspace,browse=()=>api('browse',{view:'Home',offset:0,personalized:true});
 assert.ok((await browse()).spotlight.people.some(p=>p.id==='rio'));
 await api('follow',{id:'rio'});
 assert.ok(!(await browse()).spotlight.people.some(p=>p.id==='rio'));
 assert.ok((await browse()).rows.some(p=>p.reason==='You follow this member'));
 await api('direct',{mode:'block',id:'rio'});
 assert.ok(!(await browse()).rows.some(r=>r.owner==='rio'));
});
