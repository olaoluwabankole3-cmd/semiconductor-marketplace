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
test('goal and skills rank relevant resources, skip completed items and keep saved order intact',()=>{
 vm.runInNewContext(src+`
 const list=homePicks(resources,{goal:'Learn',skills:'verification, Python'},{nand:'Done'});
 assert.equal(list[0][0],'cocotb');assert.equal(list.length,2);
 assert.equal(resources[0][0],'nand');
 assert.equal(homePicks(resources,{goal:'Careers'},{} )[0][1],'Careers');
 assert.ok(!homePicks(resources,{goal:'Explore'},{nand:'Done'}).some(r=>r[0]==='nand'));
 `,{document:{querySelector:()=>({}),addEventListener(){}},window:{addEventListener(){}},assert});
});
test('mobile menu routes, skill chips deduplicate, profile preview escapes member data',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={focus(){},showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 await vm.runInNewContext(src+`
 (async()=>{
  me={uid:'u',profile:{name:'<script>',headline:'<img>',skills:'RTL',goal:'Learn'}};
  api=async()=>({rows:[],counts:{}});
  await act('menu');assert.equal(modal.open,true);
  assert.match($('#editor').innerHTML,/Marketplace/);
  await act('navigate','Profile');assert.equal(modal.open,false);
  await act('edit');assert.doesNotMatch($('#editor').innerHTML,/<script>|<img>/);
  const input=$('input[name=skills]');input.value='rtl';
  await act('skill','RTL');await act('skill','FPGA');assert.equal(input.value,'rtl, FPGA');
 })()`,{document,window:{addEventListener(){},scrollTo(){}},assert});
});
test('reply drafts survive refreshing a thread, escape HTML and clear on logout',async()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={showModal(){this.open=true},close(){this.open=false}},addEventListener(){}};
 await vm.runInNewContext(src+`
 (async()=>{
  me={uid:'u',profile:{name:'Member'}};
  const proposal={id:'p',sender:'u',entries:{owner:'v',title:'RTL'},message:'Initial'};
  api=async()=>({proposal,rows:[]});
  drafts.set('p','</textarea><img>');
  await act('refreshThread','p');
  assert.match($('#editor').innerHTML,/&lt;img&gt;/);assert.doesNotMatch($('#editor').innerHTML,/<img>/);
  await act('logout');assert.equal(drafts.size,0);
 })()`,{document,window:{addEventListener(){},scrollTo(){}},assert});
});
test('notification refresh counts unread activity without replacing a draft or changing pages',async()=>{
 const nodes={},document={title:'Workspace',querySelector:s=>nodes[s]??={},addEventListener(){}};
 let calls=0;
 const fetch=async()=>{calls++;return {ok:true,json:async()=>({events:[{fresh:true}],unread:3})}};
 await vm.runInNewContext(src+`
 (async()=>{
  me={uid:'u',profile:{name:'Ada'}};
  modal.open=true;
  await checkActivity();assert.equal(document.title,'Workspace');
  modal.open=false;await checkActivity();await checkActivity();
  assert.equal(document.title,'(4) Workspace');
  assert.match(account.innerHTML,/Activity · 4/);
  assert.equal(section,'Home');
 })()`,{document,window:{addEventListener(){}},fetch,assert});
 assert.equal(calls,1);
});
test('email verification controls are opt-in and preserve the private recovery option',()=>{
 const nodes={},document={querySelector:s=>nodes[s]??={value:"",close(){}},addEventListener(){}};
 vm.runInNewContext(src+`
 gate('register');
 assert.doesNotMatch(view.innerHTML,/Email me a code/);
 assert.match(view.innerHTML,/We don’t verify/);
 emailCodes=true;
 $('input[name=username]').value='test@example.org';
 gate('register');
 assert.match(view.innerHTML,/Email me a code/);
 assert.equal($('input[name=emailCode]').disabled,false);
 $('input[name=emailCode]').value='12345678';
 toggleEmailFields();assert.equal($('input[name=code]').required,false);
 $('input[name=username]').value='handle';
 toggleEmailFields();assert.ok($('#mail-check').hidden);
 assert.equal($('input[name=emailCode]').disabled,true);
 assert.equal($('input[name=code]').required,true);
 saveCode({signedIn:true,mailboxVerified:false,recovery:'test'},'test@example.org');
 assert.match(view.innerHTML,/could not be enabled/);
 `,{assert,document,window:{addEventListener(){},scrollTo(){}},history:{replaceState(){}}});
});
