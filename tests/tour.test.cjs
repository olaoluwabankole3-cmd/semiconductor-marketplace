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
 assert.equal((await session()('browse',{offset:0,view:'Inbox'})).rows.length,2);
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
test('community feed, replies, private follows and stage filters reset between tours',async()=>{
 const api=session(),browse=(view,extra={})=>api('browse',{view,offset:0,...extra});
 await api('follow',{id:'rio'});
 const followed=await browse('Home',{following:true});
 assert.ok(followed.rows.length&&followed.rows.every(r=>r.owner==='rio'));
 await api('like',{id:'brief'});
 await api('comment',{id:'brief',message:'Sample comment'});
 const item=(await browse('Home',{entryId:'brief'})).rows[0];
 assert.equal(item.appreciations[0].count,1);
 assert.equal(item.discussion[0].count,1);
 const comment=(await api('comments',{id:'brief',offset:0})).rows[0];
 await api('removeComment',{id:comment.id});
 assert.equal((await api('comments',{id:'brief',offset:0})).rows.length,0);
 await api('stage',{id:'incoming',stage:'Shortlisted'});
 assert.equal((await browse('Inbox',{stage:'New'})).rows.length,1);
 assert.equal((await browse('Inbox',{stage:'Shortlisted'})).rows.length,1);
 assert.equal((await session()('browse',{view:'Home',offset:0,following:true})).rows.length,0);
});
test('investor tour renders all guided sections and escapes comments',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 const src=fs.readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
 await vm.runInNewContext(src+`
 (async()=>{
   await start();
   for(const [key] of stops){
     await act('tab',key);
     assert.match(view.innerHTML,/class="guide"/);
     assert.doesNotMatch(view.innerHTML,/undefined|Invalid Date/);
   }
   await act('tab','Home');
   await act('comments','brief');
   await act('comment','brief',{message:'<script>unsafe</script>'});
   assert.match($('#editor').innerHTML,/&lt;script&gt;/);
 })()`,{document,window:{sampleWorkspace:session(),scrollTo(){},addEventListener(){}},assert});
});
test('buyer selection, revision and final approval require sequential delivery',async()=>{
 const api=session(),id='incoming',step=(operation,expected=0)=>api('project',{id,operation,expected,note:'Review notes'});
 await assert.rejects(step('approve'));
 await step('select');
 await assert.rejects(step('select'));
 await assert.rejects(step('submit'));
 await api('simulateDelivery',{id});
 await step('revise');
 await assert.rejects(step('approve'));
 await api('simulateDelivery',{id});
 await step('approve');
 await api('simulateDelivery',{id});
 await assert.rejects(step('approve'));
 await step('approve',1);
 await assert.rejects(step('approve',1));
 const {rows}=await api('browse',{view:'Inbox',projects:true,entryId:'mine',offset:0});
 assert.equal(rows.length,1);
 assert.equal(rows[0].checkpoint,2);
 assert.equal(rows[0].stage,'Completed');
});
test('course completion cannot skip lessons or count a retry twice',async()=>{
 const api=session(),learn=step=>api('lesson',{id:'class',step});
 await assert.rejects(learn(0));
 assert.equal((await learn(-1)).done,0);
 assert.equal((await learn(2)).done,0);
 assert.equal((await learn(0)).done,1);
 assert.equal((await learn(0)).done,1);
 for(const n of [1,2,3])assert.equal((await learn(n)).done,n+1);
 assert.equal((await learn(-1)).done,4);
 const {rows}=await api('browse',{view:'Saved',offset:0});
 assert.equal(rows.find(e=>e.id==='class').tracking[0].status,'Completed');
});
test('applications stay in the relevant thread and supplier filters use the title',async()=>{
 const api=session(),url='https://example.org/cv';
 await api('reply',{id:'role',portfolio_url:url,message:'Example job application'});
 const {rows}=await api('browse',{view:'Inbox',offset:0,entryId:'role'});
 assert.equal(rows.length,1);
 assert.equal(rows[0].portfolio_url,url);
 const industry=await api('browse',{view:'Industry',offset:0,specialty:'Packaging'});
 assert.equal(industry.rows[0].id,'lab');
});
test('social posts retain their source, reaction choice and reply context',async()=>{
 const api=session(),home=async()=> (await api('browse',{view:'Home',offset:0})).rows;
 await api('publish',{kind:'Post',title:'Design',details:'Sample technical post.',snippet:'wire rst_n;'});
 assert.equal((await home())[0].snippet,'wire rst_n;');
 await api('react',{id:'clock',reaction:'Helpful'});
 await api('react',{id:'clock',reaction:'Insightful'});
 const post=(await home()).find(r=>r.id==='clock');
 assert.equal(post.liked[0].reaction,'Insightful');
 assert.equal(post.appreciations[0].count,1);
 await api('comment',{id:'clock',message:'Which clock?'});
 const thread=async()=> (await api('comments',{id:'clock',offset:0})).rows;
 const parent=(await thread())[0].id;
 await api('comment',{id:'clock',parent,message:'The first one.'});
 assert.equal((await thread())[0].context.body,'Which clock?');
 await api('repost',{id:'clock',message:'Useful example.'});
 assert.equal((await home())[0].context.title,post.title);
 await assert.rejects(api('repost',{id:'clock',message:'A duplicate.'}));
 await api('remove',{id:'clock'});
 assert.equal((await home()).some(r=>r.repost_of==='clock'),false);
});
