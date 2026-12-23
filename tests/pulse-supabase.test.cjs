const test=require('node:test'),assert=require('node:assert/strict');
const {collect}=require('../lib/pulse-supabase.cjs');
const now=Date.parse('2026-12-23T18:37:00Z');
const clip={title:'Fabrication report',url:'https://example.test/fabrication',kind:'News',source:'Publisher',date:new Date(now-60000).toISOString()};
const down={name:'Publisher',run:async()=>{throw Error('offline')}};
test('a failed publisher keeps its recent batch while a successful source lets Pulse publish',async()=>{
 const previous={batches:{Publisher:{checked:new Date(now-1000).toISOString(),items:[clip]}}};
 const other={name:'Other',run:async()=>[]};
 const result=await collect(previous,now,[down,other]);
 assert.equal(result.edition.mode,'supabase');
 assert.deepEqual(result.edition.items,[clip]);
 assert.deepEqual(result.edition.unavailable,['Publisher']);
 await assert.rejects(collect(previous,now,[down]),/All Pulse sources failed/);
});
test('the preview API refuses to read a Supabase environment other than SAGE-Staging',async t=>{
 const env={VERCEL_ENV:'preview',SAGE_PULSE_BACKEND:'supabase',FUSEIN_SUPABASE_URL:'https://wrong.supabase.co',FUSEIN_PUBLISHABLE_KEY:'test-key'};
 for(const [k,v] of Object.entries(env)){const old=process.env[k];process.env[k]=v;t.after(()=>{if(old===undefined)delete process.env[k];else process.env[k]=old});}
 t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected database call'));
 const res={setHeader(){},status(code){this.statusCode=code;return this},json(body){return body}};
 await require('../api/wire.js')({method:'GET',query:{pulse:'1'}},res);
 assert.equal(res.statusCode,503);
});
