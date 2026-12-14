const assert=require('node:assert/strict');
const vm=require('node:vm');
const src=require('node:fs').readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
const nodes={},document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
require('node:test')('filter, open a conversation, escape markup and reply',async()=>{
 await vm.runInNewContext(src+`
 (async()=>{
 me={uid:'1',profile:{name:'Me'}};
 const proposal={id:'p',sender:'2',message:'Initial request',profiles:{name:'Designer'},entries:{owner:'1',title:'IP design',profiles:{name:'Me'}}};
 const replies=[{body:'<b>Unsafe</b>',author:'2'}];
 let last;
 api=async(action,b)=>{
  if(action==='message')replies.push({body:b.message,author:'1'});
  if(action==='thread')return {proposal,rows:replies,more:false};
  last=b;
  return {rows:b.view==='Inbox'?[{...proposal,replies}]:[],more:false};
 };
 await act('tab','Marketplace');
 await act('search','',{search:' RTL ',category:'Request',mine:'on'});
 assert.equal(last.search,'RTL');assert.equal(last.mine,true);
 assert.match(view.innerHTML,/No matching results/);
 await act('tab','Inbox');assert.equal(last.search,undefined);
 assert.match(view.innerHTML,/Open conversation/);
 await act('thread','p');
 assert.match($('#editor').innerHTML,/&lt;b&gt;Unsafe/);
 await act('message','p',{message:'Thanks!'});
 assert.match($('#editor').innerHTML,/Thanks!/);
 })()`,{document,window:{scrollTo(){},addEventListener(){}},assert});
});
