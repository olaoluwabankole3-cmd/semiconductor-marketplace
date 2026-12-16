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
test('email signup and recovery show the correct private identifier',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={close(){}},addEventListener(){}};
 await vm.runInNewContext(src+`
 (async()=>{
 for(const action of ['register','recover']){
  gate(action);
  assert.match(view.innerHTML,/Email or username/);
  api=async(a,b)=>{assert.equal(a,action);assert.equal(b.username,'Ada@example.org');return {signedIn:true,recovery:'sample'}};
  await act(action,'',{username:'Ada@example.org',accepted:'on'});
  assert.ok(view.innerHTML.includes('>ada@example.org</strong>'));
  assert.equal($('#recovery').textContent,'sample');
 }
 })()`,{document,window:{scrollTo(){},addEventListener(){}},history:{replaceState(){}},assert});
});
for(const [role,target,kind] of [['Source','Marketplace','Request'],['Design','Profile','Portfolio'],['Teach','Academy','Academy'],['Supply','Companies','company']]){
 test('role signup, onboarding and first action for '+role,async()=>{
  const nodes={},document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
  await vm.runInNewContext(src+`
  (async()=>{
   const state={uid:'test'};
   api=async(a,b)=>{
    if(a==='state')return {...state};
    if(a==='profile'){state.profile=b;return {}}
    if(a==='browse')return {rows:[],counts:{}};
    throw Error('unexpected call '+a);
   };
   await start();
   assert.ok(view.innerHTML.includes('value="'+role+'" selected'));
   await act('profile','',{name:'Member',headline:'Design team',skills:'RTL',goal:role});
   assert.match(view.innerHTML,/Welcome, Member/);
   await act('launch');
   assert.equal(section,target);
   assert.ok(modal.open);
   assert.ok($('#editor').innerHTML.includes(kind==='company'?'data-action="company"':'<option>'+kind+'</option>'));
  })()`,{role,target,kind,document,location:{pathname:'/app/',search:'?join=1&role='+role},URLSearchParams,window:{scrollTo(){},addEventListener(){}},assert});
 });
}
test('external library, saved progress and safe activity preview',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 await vm.runInNewContext(src+`
 (async()=>{
  me={profile:{goal:'Learn',name:'Member',headline:'Engineering'}};
  const info={library:{hdl:'Done'},unread:1,events:[{name:'<svg>',title:'<script>',fresh:true,kind:'Comment',id:'1',at_time:new Date()}]};
  api=async a=>a==='updates'?info:{rows:[],counts:info};
  for(const [area,n] of [['Academy',4],['Careers',2],['Industry',3],['Saved',1]]){
    await act('tab',area);
    assert.equal((view.innerHTML.match(/rel="noopener noreferrer"/g)||[]).length,n);
    assert.doesNotMatch(view.innerHTML,/No resources yet|No open roles|No suppliers listed/);
  }
  assert.match(view.innerHTML,/selected>Done/);
  assert.match(account.innerHTML,/Activity · 2/);
  await act('updates');assert.doesNotMatch($('#editor').innerHTML,/<svg>|<script>/);
 })()`,{document,window:{scrollTo(){},addEventListener(){}},assert});
});
