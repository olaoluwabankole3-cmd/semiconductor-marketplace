const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
function check(code){
 const document={querySelector:()=>({}),addEventListener(){}};
 vm.runInNewContext(src+'\nme={uid:"me",profile:{name:"Test"}};'+code,{assert,document,window:{addEventListener(){}}});
}
test('For you promotes one conversation only on desktop without changing the source page',()=>check(`
 const rows=[{kind:'Request',id:'brief'},{kind:'Post',id:'question'},{kind:'Post',id:'code'}];
 card=r=>r.id+' ';
 window.matchMedia=()=>({matches:true});
 assert.match(community(rows,{}),/^question brief/);
 assert.equal(rows[0].id,'brief');
 filters={latest:true};assert.match(community(rows,{}),/^brief question/);
 filters={};window.matchMedia=()=>({matches:false});
 assert.match(community(rows,{}),/^brief question/);
`));
test('conversation shortcuts distinguish a single comment and escape member content',()=>check(`
 const chat={id:'a',title:'<script>',profiles:{name:'<b>'},discussion:[{count:1}]};
 const html=socialColumn([chat],{});
 assert.match(html,/1 comment</);assert.doesNotMatch(html,/<script>|<b>/);
 chat.discussion[0].count=2;assert.match(socialColumn([chat],{}),/2 comments</);
`));
test('feed reply drafts stay on their own post and closed posts cannot be replied to',()=>check(`
 replyDrafts.set('original','draft "<test>');
 const post={kind:'Post',id:'original',title:'Question'};
 assert.match(quickComment(post),/draft &quot;&lt;test&gt;/);
 assert.doesNotMatch(quickComment({...post,id:'other'}),/draft/);
 assert.equal(quickComment({...post,closed:true}),'');
`));
test('quiet feeds use a labeled editorial prompt without creating a member post',()=>check(`
 me.profile.skills='Physical design, RISC-V';
 const rows=[];
 assert.match(community(rows,{}),/SAGE prompt · Physical design/);
 assert.equal(rows.length,0);
 card=()=>'<article>member</article>';
 assert.doesNotMatch(community([{}, {}, {}],{}),/sage-prompt/);
 for(const key of ['news','latest','following','mine','search']){
  filters={[key]:true};
  assert.doesNotMatch(community([],{}),/sage-prompt/);
 }
 filters={};promptHidden=true;assert.equal(promptPanel(),'');
`));
test('network matches are exact, escaped and limited to public skills',()=>check(`
 me.profile.skills='RTL, rtl; RISC-V, C++, <demo>';
 me.profile.privateTerms=['private'];
 assert.deepEqual([...commonTopics({id:'other',skills:'rtl; risc-v, private, C'})],['RTL','RISC-V']);
 assert.equal(connectionReason({id:'me',skills:'RTL'}),'');
 assert.match(connectionReason({id:'other',skills:'<demo>'}),/&lt;demo&gt;/);
 assert.doesNotMatch(networkTopics(),/private|<demo>|C\\+\\+/);
 assert.match(socialColumn([],{people:[{name:'Peer',id:'other',reason:'Shared skill · <demo>'}]}),/Shared skill · &lt;demo&gt;/);
`));
test('return summary separates chat counts and groups only matching events',()=>check(`
 const item={id:'a',kind:'Helpful',fresh:true,name:'Member'};
 const events=[item,item,{...item,fresh:false},{...item,id:'b'},{...item,kind:'Reply'}];
 const grouped=groupActivity(events);
 assert.equal(grouped.length,4);assert.equal(grouped[0].total,2);
 assert.equal(item.total,undefined);
 center={events,dmUnread:1,unread:3,orgInvites:1};
 assert.equal(unreadSummary(center),'1 direct chat · 2 listing conversations · 1 reply or comment · 1 invitation · 3 community updates');
 assert.match(returnStrip(),/unreadActivity/);
 filters={news:true};assert.equal(returnStrip(),'');
 filters={};center={};assert.match(returnStrip(),/hidden/);
`));
