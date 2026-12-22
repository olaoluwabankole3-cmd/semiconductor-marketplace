const {test}=require('node:test'),assert=require('node:assert/strict');
const {valid,engage}=require('../lib/engagement.cjs');
const c=require('../lib/intake-server.cjs');
const id='a9255bcd-9582-4531-9232-58c8e819e602',subject='e:'+id;
const run=(b,db=()=>assert.fail('unexpected database call'))=>engage({headers:{origin:'https://pulse.sage-private-cohort-fteb.pages.dev'}},{},b,db,status=>status,result=>result);
test('engagement accepts canonical edition and Pulse references only',()=>{
 for(const key of [subject,'p:https://arxiv.org/abs/2612.12345','p:https://www.eetimes.com/a','p:https://www.youtube.com/watch?v=abcdefghi01'])assert(valid(key));
 for(const key of ['e:abc','p:https://arxiv.org/abs/a','p:https://www.eetimes.com.bad.org/a','p:https://me@www.eetimes.com/a','p:https://www.youtube.com/watch?v=abcdefghij1&list=other','p:https://sagenetwork.site/private','p:javascript:alert(1)','p:https://www.eetimes.com/'+'b'.repeat(501)])assert(!valid(key));
});
test('engagement bounds batch and pagination and rejects bad operations',async()=>{
 for(const b of [{op:'summary',subjects:[]},{op:'summary',subjects:Array(61).fill(subject)},{op:'summary',subjects:[subject,'bad']},{op:'remove',subject,id:'bad'},{op:'thread',subject,offset:-1},{op:'thread',subject,offset:1.5},{op:'edit',subject}])assert.equal(await run(b),400);
});
test('only session authority supplies actor and origin',async t=>{
 t.mock.method(c,'rate',async()=>true);
 const db=(path,method,data)=>{assert.equal(path,'rpc/sage_feed_engage');assert.equal(method,'POST');return data};
 assert.deepEqual(await run({op:'summary',subjects:[subject,subject]},db),{op:'summary',p:{subjects:[subject]}});
 assert.deepEqual(await run({op:'like',subject,actor:id},db),{op:'like',p:{subject}});
 assert.deepEqual(await run({op:'repost',subject,origin:'https://example.org',message:'  hello  '},db),{op:'repost',p:{subject,origin:'https://pulse.sage-private-cohort-fteb.pages.dev',message:'hello'}});
 await assert.rejects(run({op:'comment',subject,message:'  '}),/Invalid field/);
 await assert.rejects(run({op:'comment',subject,message:'x'.repeat(601)}),/Invalid field/);
});
test('limits apply before writes and duplicate reposts return conflicts',async t=>{
 const rate=t.mock.method(c,'rate',async()=>false);
 for(const op of ['comment','repost'])assert.equal(await run({op,subject,message:'test'}),429);
 rate.mock.mockImplementation(async()=>true);
 assert.equal(await run({op:'repost',subject},()=>{throw {status:409}}),409);
});
test('member likes lock only the current controls and ignore detached cards',async()=>{
 const src=require('node:fs').readFileSync('app/work.js','utf8');
 const fn=src.slice(src.indexOf('async function togglePostLike'),src.indexOf("$('#dismiss').onclick"));
 const row={id:'sample',liked:[],appreciations:[{count:1}]};
 let resolve,calls=0;
 const app={feedRows:[row],api:()=>{calls++;return new Promise(done=>resolve=done)}};
 require('node:vm').runInNewContext(fn,app);
 const b={dataset:{id:row.id},isConnected:true,closest:()=>({querySelectorAll:()=>[b]})};
 const done=app.togglePostLike(b);
 assert.equal(b.disabled,true);
 await app.togglePostLike(b);assert.equal(calls,1);
 b.isConnected=false;resolve();await done;
 assert.equal(b.disabled,false);assert.equal(row.appreciations[0].count,1);
});
