const test=require('node:test'),assert=require('node:assert/strict');
const handler=require('../api/wire.js');
const current='https://zbzhaotfcqylybblzsib.supabase.co';
const fallback='https://sage-pulse-live.olaoluwabankole3.workers.dev/edition.json';

for(const scenario of ['supabase','outage','stale','preview']){
 test('Pulse selects its expected backend for '+scenario,async t=>{
  const env={VERCEL_ENV:scenario==='preview'?'preview':'production',FUSEIN_SUPABASE_URL:current,
   FUSEIN_PUBLISHABLE_KEY:'test-key',SAGE_PULSE_EDITION:fallback};
  for(const [name,value] of Object.entries(env)){
   const previous=process.env[name];
   process.env[name]=value;
   t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
  }
  const checked=new Date().toISOString();
  const row={kind:'Video',title:'Reference video',url:'https://example.test/video',date:checked};
  const requested=[];
  t.mock.method(globalThis,'fetch',async url=>{
   requested.push(url);
   if(url===fallback)return Response.json({checked,items:[row]});
   assert(url.startsWith(current+'/rest/v1/pulse_snapshot?'));
   if(scenario==='outage')return new Response(null,{status:503});
   return Response.json([{edition:{mode:'supabase',checked:scenario==='stale'?'2000-01-01':checked,
    items:[row],more:[{...row,url:'https://example.test/another'}]}}]);
  });
  const res={setHeader(){},status(code){this.code=code;return this},json(value){return value}};
  const data=await handler({method:'GET',query:{pulse:'1'}},res);
  assert.equal(res.code,200);
  assert.equal(requested.includes(fallback),scenario!=='supabase');
  assert.equal(requested.some(url=>url.startsWith(current)),scenario!=='preview');
  assert.equal(data.more.length,scenario==='supabase'?1:0);
 });
}
