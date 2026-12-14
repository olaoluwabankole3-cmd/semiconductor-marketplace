const test=require('node:test');
const vm=require('node:vm');
const fs=require('node:fs');
const assert=require('node:assert/strict');
function session(){
 const window={};
 vm.runInNewContext(fs.readFileSync('tour/sample.js','utf8'),{window});
 return window.sampleWorkspace;
}
test('a practice session can send a sample proposal, read a thread and reset without a server',async()=>{
 const api=session(),browse=view=>api('browse',{offset:0,view});
 const {rows}=await browse('Marketplace');
 const id=rows.find(e=>e.kind==='Request').id;
 await api('reply',{id,message:'My sample timeline'});
 const inbox=await browse('Inbox');
 assert.equal(inbox.rows[0].message,'My sample timeline');
 const threadId=inbox.rows[0].id;
 await api('message',{id:threadId,message:'Follow up'});
 const thread=await api('thread',{id:threadId,offset:0});
 assert.equal(thread.rows[0].body,'Follow up');
 await api('track',{id,status:'Saved'});
 assert.ok((await browse('Saved')).rows.some(r=>r.id===id));
 assert.equal((await session()('browse',{offset:0,view:'Inbox'})).rows.length,1);
 assert.equal((await api('state')).admin,undefined);
 await assert.rejects(api('members'));
});
test('tour is isolated from live membership and HTTP connections',()=>{
 const tour=fs.readFileSync('tour/index.html','utf8');
 assert.ok(tour.indexOf('sample.js')>=0&&tour.indexOf('sample.js')<tour.indexOf('work.js'));
 assert.ok(!fs.readFileSync('app/index.html','utf8').includes('sample.js'));
 const policy=require('../vercel.json').headers.find(r=>r.source.startsWith('/tour')).headers[0].value;
 assert.match(policy,/connect-src 'none'/);
 assert.match(policy,/form-action 'none'/);
});
