'use strict';
// A per-tab simulation. Nothing from this file is loaded by the member or founder app.
window.sampleWorkspace=(()=>{
 const uid='self',now=Date.now(),ago=m=>new Date(now-m*60000).toISOString();
 const person=(id,name,headline,skills,location,bio)=>({id,name,headline,skills,location,bio});
 const people=[
  person(uid,'Ada Nwosu','Verification engineer','SystemVerilog, UVM, Python','Lagos, Nigeria','I build reusable testbenches and mentor junior engineers.'),
  person('rio','Ravi Sen','Design lead','RTL, IP integration, RISC-V','Bengaluru, India','Building low-power sensor interfaces for embedded systems.'),
  person('lin','Lin Park','Packaging specialist','Assembly, DFT, Reliability','Hsinchu, Taiwan','Helping teams prepare their first devices for manufacturing.'),
  person('sam','Sam Bello','Digital design instructor','Verilog, FPGA, Timing','Accra, Ghana','Teaching practical digital design with open-source tools.')
 ];
 const companies=[
  {id:'rio',name:'Aster Vale Silicon',specialty:'Low-power ASIC, Verification',description:'A design team developing sensor interfaces for battery-powered devices.'},
  {id:'lin',name:'Luma Ferry Labs',specialty:'Packaging, Test',description:'Prototype assembly and reliability planning for small hardware teams.'}
 ];
 const entry=(id,kind,owner,title,details,company=null)=>({id,kind,owner,title,details,company,closed:false,link:''});
 let posts=[
  entry('brief','Request','rio','Verify a low-power sensor interface','We need a coverage plan and a reusable UVM environment for an SPI controller. Include your approach to reset handling and an estimated timeline.','rio'),
  entry('work','Portfolio',uid,'A reusable UART testbench','A configurable test environment with framing error injection, a scoreboard and functional coverage.'),
  entry('role','Careers','rio','FPGA prototyping engineer','Remote · Full time. Bring RTL designs onto development boards and document the bring-up process.','rio'),
  entry('class','Academy','sam','From RTL to timing closure','A four-part workshop on synthesizing your first design, reading timing reports and resolving setup violations.'),
  entry('lab','Industry','lin','Prototype packaging review','Compare assembly options for a small engineering run. Receive a readiness checklist and test plan.','lin'),
  entry('ip','IP','rio','Configurable SPI controller','Reusable RTL with programmable word length and clock polarity. Ask about evaluation terms.','rio'),
  entry('service','Service','lin','Design for test review','A structured review of scan strategy and production test coverage.','lin'),
  entry('mine','Request',uid,'Review a verification curriculum','Seeking a technical reviewer for three hands-on lessons in digital verification.')
 ];
 let serial=0,threads=[{id:'incoming',entry:'mine',sender:'sam',message:'I can review the three labs this week. Should I focus on coverage or debugging?',created_at:ago(45),activity_at:ago(45),stage:'New',replies:[],receipts:[]}];
 const tracking=new Map([['class','Learning'],['role','Saved']]);
 const profile=id=>people.find(p=>p.id===id);
 const company=id=>companies.find(c=>c.id===id);
 const listing=id=>posts.find(e=>e.id===id);
 const liked=new Set(),comments=[];
 posts.forEach((p,i)=>p.created_at=ago(20+i*35));
 const expand=e=>({...e,appreciations:[{count:Number(liked.has(e.id))}],liked:liked.has(e.id)?[{}]:[],discussion:[{count:comments.filter(c=>c.entry===e.id).length}],profiles:profile(e.owner),companies:company(e.company),tracking:tracking.has(e.id)?[{status:tracking.get(e.id)}]:[]});
 const expandThread=t=>({...t,profiles:profile(t.sender),entries:expand(listing(t.entry)),replies:t.replies.slice(-1)});
 const counts=()=>({published:posts.filter(e=>e.owner===uid&&!e.closed).length,saved:tracking.size,threads:threads.length,unread:threads.filter(t=>t.sender!==uid&&!t.receipts.length).length});
 return async function simulate(action,b={}){
  const e=listing(b.id),t=threads.find(x=>x.id===b.id);
  switch(action){
   case 'like':liked.add(b.id);break;
   case 'unlike':liked.delete(b.id);break;
   case 'follow':case 'unfollow':profile(b.id).follows=action==='follow'?[{}]:[];break;
   case 'comment':comments.unshift({id:'c'+ ++serial,entry:b.id,author:uid,entries:e,profiles:profile(uid),body:b.message,created_at:ago(0)});break;
   case 'comments':{
    const matches=comments.filter(c=>c.entry===b.id);
    return {rows:matches.slice(b.offset,b.offset+10),more:matches.length>b.offset+10};
   }
   case 'removeComment':{const i=comments.findIndex(x=>x.id===b.id);if(i>=0)comments.splice(i,1);break;}
   case 'state':return {uid,profile:profile(uid),company:company(uid)};
   case 'person':return {profile:profile(b.id)};
   case 'profile':Object.assign(profile(uid),b,{id:uid});break;
   case 'company':
    if(!company(uid))companies.unshift({id:uid});
    Object.assign(company(uid),b,{id:uid});break;
   case 'browse':{
    let rows;
    if(b.view==='Network')rows=people;
    else if(b.view==='Companies')rows=companies;
    else if(b.view==='Inbox')rows=threads.filter(r=>!b.stage||r.stage===b.stage).sort((a,b)=>b.activity_at.localeCompare(a.activity_at)).map(expandThread);
    else rows=posts.filter(item=>{
     if(b.entryId&&item.id!==b.entryId)return false;
     if(b.following&&!profile(item.owner).follows?.length)return false;
     if(b.companyId&&b.companyId!==item.company)return false;
     if(b.mine&&item.owner!==uid)return false;
     if(b.owner&&item.owner!==b.owner)return false;
     if(b.view==='Saved')return tracking.has(item.id);
     if(!b.mine&&!b.owner&&item.closed)return false;
     if(b.view==='Marketplace')return ['Request','Service','IP'].includes(item.kind)&&(!b.category||item.kind===b.category);
     return b.view==='Home'||b.view===item.kind;
    }).map(expand);
    if(b.search)rows=rows.filter(row=>Object.values(row).join(' ').toLowerCase().includes(b.search.toLowerCase()));
    return {rows:rows.slice(b.offset,b.offset+12),more:rows.length>b.offset+12,counts:counts(),spotlight:{
     following:people.filter(p=>p.follows?.length).length,people:people.filter(p=>p.id!==uid&&!p.follows?.length),firms:companies.filter(c=>c.id!==uid),picks:posts.filter(p=>p.owner!==uid&&!p.closed).slice(0,3)}};
   }
   case 'publish':posts.unshift(entry('p'+ ++serial,b.kind,uid,b.title,b.details,b.company==='yes'?uid:null));break;
   case 'track':if(b.status)tracking.set(b.id,b.status);else tracking.delete(b.id);break;
   case 'close':case 'reopen':e.closed=action==='close';break;
   case 'remove':posts=posts.filter(x=>x!==e);threads=threads.filter(x=>x.entry!==b.id);tracking.delete(b.id);break;
   case 'reply':{
    if(threads.some(x=>x.sender===uid&&x.entry===e.id))throw Error('Already submitted. Check your inbox.');
    const date=new Date().toISOString();
    threads.unshift({id:'t'+ ++serial,entry:e.id,sender:uid,message:b.message,stage:'New',created_at:date,activity_at:date,replies:[],receipts:[]});break;
   }
   case 'thread':t.receipts=[{seen:t.activity_at}];return {proposal:expandThread(t),rows:t.replies.slice().reverse().slice(b.offset,b.offset+20).reverse(),more:t.replies.length>b.offset+20};
   case 'withdraw':threads=threads.filter(x=>x!==t);break;
   case 'stage':case 'message':
    t.activity_at=new Date().toISOString();
    if(action==='stage')t.stage=b.stage;
    else t.replies.push({author:uid,body:b.message,created_at:t.activity_at});
    break;
   default:throw Error('Unavailable in the tour.');
  }
  return {};
 };
})();
