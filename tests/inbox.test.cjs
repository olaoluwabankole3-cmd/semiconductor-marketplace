const test=require('node:test'),assert=require('node:assert/strict'),{connection,wake}=require('../lib/inbox.cjs');
const cfg={anon:'sb_publishable_test',u:'https://demo.supabase.co',salt:'x'.repeat(40)};
test('channel hints contain no identity, message or credentials',async t=>{
 const a=connection(cfg,'Member-A'),b=connection(cfg,'Member-B');
 assert.notEqual(a.topic,b.topic);
 assert.equal(a.topic,connection(cfg,'member-a').topic);
 assert.equal(connection({...cfg,anon:'sb_secret_example'},'Member-A'),null);
 const jwt=role=>'header.'+Buffer.from(JSON.stringify({role})).toString('base64url')+'.signature';
 assert.equal(connection({...cfg,anon:jwt('service_role')},'Member-A'),null);
 assert.ok(connection({...cfg,anon:jwt('anon')},'Member-A'));
 let req;
 t.mock.method(global,'fetch',async(url,opts)=>{req={url,opts};return Response.json({});});
 assert.equal(await wake(cfg,['Member-A','Member-B']),true);
 assert.equal(req.url,'https://demo.supabase.co/realtime/v1/api/broadcast');
 assert.doesNotMatch(req.opts.body,/Member|publishable|secret|sender|recipient|body/i);
 assert.deepEqual(JSON.parse(req.opts.body).messages.map(m=>m.payload),[{},{}]);
 assert.equal(JSON.parse(req.opts.body).messages[1].topic,b.topic);
});
test('delivery survives realtime outage',async t=>{
 t.mock.method(global,'fetch',async()=>{throw Error('offline');});
 assert.equal(await wake(cfg,['a']),false);
});
test('status always uses authenticated user and failed sends never signal',async t=>{
 const member=require('../api/member');
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:cfg.u,FUSEIN_PUBLISHABLE_KEY:cfg.anon,FUSEIN_RATE_SECRET:cfg.salt});
 const uid='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let delivered=false,wakes=0;
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('member_access'))return Response.json(true);
  if(url.endsWith('sage_inbox_status')){
    assert.deepEqual(JSON.parse(init.body),{peer:id,subscribe:false});
    return Response.json({dmUnread:1});
  }
  if(url.endsWith('sage_direct'))return Response.json(delivered?{rows:[]}:null);
  if(url.endsWith('broadcast')){wakes++;throw Error('offline');}
  throw Error('unexpected');
 });
 async function call(body,expected=200,cookie='__Host-fusein='+token){
  const req={method:'POST',headers:{cookie,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected);return res.data;
 }
 const status={action:'inboxStatus',peer:id,uid:id,connect:true};
 await call(status,401,'');await call({...status,peer:'bad'},400);
 const data=await call(status);
 assert.equal(data.connection.topic,connection(cfg,uid).topic);
 assert.equal(JSON.stringify(data).includes(token),false);
 const send={action:'direct',mode:'send',id,message:'Private'};
 await call(send,403);assert.equal(wakes,0);
 delivered=true;await call(send);assert.equal(wakes,1);
});
test('a refresh during an in-flight inbox read is not overwritten by idle polling',async()=>{
 const noop=()=>{};
 const window={addEventListener:noop,removeEventListener:noop};
 let timer,finish;
 require('node:vm').runInNewContext(require('node:fs').readFileSync('app/inbox.js','utf8'),{
  window,document:window,setTimeout:(fn,delay)=>{timer={fn,delay};},clearTimeout:noop,clearInterval:noop
 });
 const watcher=window.watchInbox({peer:()=>null,read:()=>new Promise(resolve=>{finish=resolve;}),apply:noop,live:noop,failed:assert.fail});
 const inFlight=timer.fn();watcher.refresh();finish({});await inFlight;
 assert.ok(timer.delay<=1000,'new message must be checked promptly');
 watcher.stop();
});
