const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync('app/work.js','utf8').split('run(async()=>{try{await start()')[0];
test('workspace overview, private tracking, companies and profile links',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 await vm.runInNewContext(src+`
 (async()=>{
 const profile={id:'1',name:'Member',skills:'RTL, UVM',headline:'Verification',website:'javascript:blocked'};
 me={uid:'1',profile,company:{...profile,name:'Example Co',description:'Company info',specialty:'RTL'}};
 const resource={id:'e',title:'Intro to RTL',owner:'1',profiles:profile,kind:'Academy',tracking:[{status:'Learning'}]};
 let saved;
 api=async(action,b)=>{
  if(action==='track'){saved=b;return {}}
  const rows={Companies:[me.company],Network:[profile],Saved:[resource]};
  return {rows:rows[b.view]||[],counts:{published:3,unread:1,threads:2,saved:7}};
 };
 await render();
 assert.match(view.innerHTML,/<strong>7/);
 assert.match(nav.innerHTML,/Inbox · 1/);
 await act('tab','Profile');assert.doesNotMatch(view.innerHTML,/javascript:/);
 await act('tab','Companies');assert.match(view.innerHTML,/Example Co/);
 await act('companyEditor');assert.match($('#editor').innerHTML,/Edit company/);
 await act('tab','Saved');assert.match(view.innerHTML,/selected>Learning/);
 await act('track','e',{status:'Completed'});assert.equal(saved.status,'Completed');
 await act('tab','Careers');await act('create');assert.match($('#editor').innerHTML,/Publish as/);
 })()`,{document,window:{scrollTo(){},addEventListener(){}},assert});
});
