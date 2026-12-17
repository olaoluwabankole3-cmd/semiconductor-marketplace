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
 people[0].discipline='Verification';
 people[1].discipline='Digital design';
 people[2].discipline='Packaging & chiplets';
 const background=[
  {id:'exp',member:uid,category:'Experience',position:'Verification engineer',organization:'Aster Vale Silicon',started:2023,description:'Built reusable UVM components for sensor interfaces.'},
  {id:'edu',member:uid,category:'Education',position:'BEng, Electrical Engineering',organization:'Meridian Institute of Technology',started:2017,ended:2022}
 ];
 const companies=[
  {id:'rio',name:'Aster Vale Silicon',specialty:'Low-power ASIC, Verification',description:'A design team developing sensor interfaces for battery-powered devices.'},
  {id:'lin',name:'Luma Ferry Labs',specialty:'Packaging, Test',description:'Prototype assembly and reliability planning for small hardware teams.'}
 ];
 const entry=(id,kind,owner,title,details,company=null)=>({id,kind,owner,title,details,company,closed:false,link:''});
 let posts=[
  entry('brief','Request','rio','Verify a low-power sensor interface','We need a coverage plan and a reusable UVM environment for an SPI controller. Include your approach to reset handling and an estimated timeline.','rio'),
  {...entry('clock','Post','sam','Reset release across clock domains','I synchronise reset release in each clock domain. How do you test the first valid cycle after reset?'),snippet:"always_ff @(posedge clk or negedge rst_n)\n  if (!rst_n) sync <= 2'b00;\n  else sync <= {sync[0], 1'b1};"},
  entry('work','Portfolio',uid,'A reusable UART testbench','A configurable test environment with framing error injection, a scoreboard and functional coverage.'),
  entry('role','Careers','rio','FPGA prototyping engineer','Remote · Full time. Bring RTL designs onto development boards and document the bring-up process.','rio'),
  entry('class','Academy','sam','From RTL to timing closure','A four-part workshop on synthesizing your first design, reading timing reports and resolving setup violations.'),
  entry('lab','Industry','lin','Prototype packaging review','Compare assembly options for a small engineering run. Receive a readiness checklist and test plan.','lin'),
  entry('ip','IP','rio','Configurable SPI controller','Reusable RTL with programmable word length and clock polarity. Ask about evaluation terms.','rio'),
  entry('service','Service','lin','Design for test review','A structured review of scan strategy and production test coverage.','lin'),
  entry('mine','Request',uid,'Review a verification curriculum','Seeking a technical reviewer for three hands-on lessons in digital verification.')
 ];
 let serial=0,threads=[{id:'incoming',entry:'mine',sender:'sam',message:'I can review the three labs this week. Should I focus on coverage or debugging?',created_at:ago(45),activity_at:ago(45),stage:'New',amount:450,currency:'USD',days:5,plan:['Lab review','Final feedback report'],checkpoint:0,pending_review:false,chosen:false,replies:[],receipts:[]}];
 const tracking=new Map([['class','Learning'],['role','Saved']]);
 const profile=id=>people.find(p=>p.id===id);
 const company=id=>companies.find(c=>c.id===id);
 const listing=id=>posts.find(e=>e.id===id);
 Object.assign(listing('work'),{contribution:'Testbench design',tooling:'UVM, SystemVerilog',outcome:'Caught a framing error during back-to-back transfers.',snippet:'assert property (@(posedge clk) valid |-> !$isunknown(data));'});
 Object.assign(listing('mine'),{market_area:'Verification',guide_price:500,price_unit:'USD',lead_days:5,deliverables:'Annotated labs and a final issue log.'});
 Object.assign(listing('brief'),{market_area:'Verification',guide_price:1800,price_unit:'USD',lead_days:21,deliverables:'Coverage report and reusable testbench.'});
 Object.assign(listing('service'),{market_area:'Test & reliability',guide_price:750,price_unit:'USD',lead_days:7});
 Object.assign(listing('ip'),{market_area:'Digital design',guide_price:1250,price_unit:'USD',lead_days:2,license_terms:'Single project. Evaluation access by request.'});
 threads.push({...threads[0],id:'competing',sender:'lin',amount:520,days:3,message:'I can reproduce each lab and provide annotated corrections in three days.',plan:['Reproduce labs','Document corrections'],replies:[],receipts:[]});
 posts.push({...entry('probe','Industry','rio','Wafer probe and test planning','Plan device screening, test coverage and probe setup.','rio'),track_type:'Testing',track_mode:'Pilot production',track_place:'Bengaluru, India',track_note:'50 units minimum · 3 weeks'});
 Object.assign(listing('lab'),{track_type:'Packaging',track_mode:'Prototype',track_place:'Hsinchu, Taiwan',track_note:'10 units minimum · 15 working days'});
 Object.assign(listing('role'),{track_type:'Full-time',track_mode:'Remote',track_place:'India',track_note:'Salary by experience · Equipment allowance'});
 Object.assign(listing('class'),{track_type:'Intermediate',track_mode:'Under an hour',track_note:'Basic Verilog and synchronous design'});
 const progress=new Map();
 listing('class').lessons=[
 'Set the clock target\nA 100 MHz clock has a 10 ns period. Write the period for a 200 MHz clock before you run synthesis.',
 'Synthesize the design\nChoose your top module and target library. After synthesis, inspect the log for missing modules and unintended latches.',
 'Read a setup report\nSubtract data arrival time from required time. If the data arrives at 10.2 ns and is required at 9.8 ns, slack is −0.4 ns.',
 'Test a fix\nTry a pipeline register on a long combinational path. Check the new latency in simulation, then compare setup and hold reports under the same constraints.'
 ];
 const liked=new Map(),comments=[];
 if(typeof window.matchMedia==='function'&&window.matchMedia('(min-width:701px)').matches){
  comments.push({id:'sample-reset',entry:'clock',author:'rio',entries:listing('clock'),profiles:profile('rio'),body:'I vary the reset release time relative to each clock edge. Do you check the first transaction as well?',created_at:ago(12)});
 }
 posts.forEach((p,i)=>p.created_at=ago(20+i*35));
 const expand=e=>({...e,lesson_count:e.lessons?.length||0,course_progress:progress.has(e.id)?[{done:progress.get(e.id)}]:[],
  proposals:threads.filter(t=>t.entry===e.id).map(({id,stage,chosen})=>({id,stage,chosen})),appreciations:[{count:Number(liked.has(e.id))}],liked:liked.has(e.id)?[{reaction:liked.get(e.id)}]:[],preview:comments.filter(c=>c.entry===e.id).slice(0,1),context:e.repost_of?{...listing(e.repost_of),profiles:profile(listing(e.repost_of).owner)}:null,discussion:[{count:comments.filter(c=>c.entry===e.id).length}],profiles:profile(e.owner),companies:company(e.company),tracking:tracking.has(e.id)?[{status:tracking.get(e.id)}]:[]});
 const expandThread=t=>({...t,profiles:profile(t.sender),entries:expand(listing(t.entry)),replies:t.replies.slice(-1)});
 const direct=new Map();
 const counts=()=>({direct:direct.size,published:posts.filter(e=>e.owner===uid&&!e.closed).length,saved:tracking.size,threads:threads.length+direct.size,unread:threads.filter(t=>t.sender!==uid&&!t.receipts.length).length});
 return async function simulate(action,b={}){
  const e=listing(b.id),t=threads.find(x=>x.id===b.id);
  switch(action){
   case 'react':liked.set(b.id,b.reaction);break;
   case 'repost':
    if(posts.some(p=>p.repost_of===b.id))throw Error('Already reposted.');
    posts.unshift({...entry('p'+ ++serial,'Post',uid,'Reposted a discussion',b.message),repost_of:b.id,created_at:ago(0)});break;
   case 'like':liked.set(b.id,'Like');break;
   case 'unlike':liked.delete(b.id);break;
   case 'follow':case 'unfollow':profile(b.id).follows=action==='follow'?[{}]:[];break;
   case 'comment':comments.unshift({id:'c'+ ++serial,entry:b.id,author:uid,parent_id:b.parent,entries:e,profiles:profile(uid),body:b.message,created_at:ago(0)});break;
   case 'comments':{
    const matches=comments.filter(c=>c.entry===b.id);
    return {rows:matches.slice(b.offset,b.offset+10).map(c=>({...c,context:matches.find(p=>p.id===c.parent_id)})),more:matches.length>b.offset+10};
   }
   case 'removeComment':{const i=comments.findIndex(x=>x.id===b.id);if(i>=0)comments.splice(i,1);comments.forEach(c=>{if(c.parent_id===b.id)c.parent_id=null;});break;}
   case 'updates':return {...counts(),events:[],conversations:threads.map(t=>{
    const e=listing(t.entry),sent=t.sender===uid;
    return {id:t.id,title:e.title,kind:e.kind,sent,name:profile(sent?e.owner:t.sender).name,
     checkpoint:t.checkpoint,chosen:t.chosen,pending_review:t.pending_review,stage:t.stage,activity_at:t.activity_at,
     fresh:!sent&&!t.receipts.length,event:t.replies.length?'reply':'new'};
   })};
   case 'direct':{
    const peer=profile(b.id);
    if(!peer||peer.id===uid)throw Error('Member unavailable.');
    const d=direct.get(b.id)||{rows:[],blocked:false};
    if(b.mode==='block')d.blocked=true;
    if(b.mode==='unblock')d.blocked=false;
    if(b.mode==='send'){
     if(d.blocked)throw Error('Unavailable.');
     d.rows.push({body:b.message,created_at:ago(0),sent:true});
     if(d.rows.length===1)d.rows.push({body:'Sample reply · Thanks for reaching out. What are you working on?',created_at:ago(0),sent:false});
    }
    if(b.mode!=='open')direct.set(b.id,d);
    return {name:peer.name,blocked:d.blocked,disabled:d.blocked,intro:!d.rows.length,rows:d.rows.slice(-30)};
   }
   case 'state':return {uid,profile:profile(uid),company:company(uid)};
   case 'person':return {profile:profile(b.id)};
   case 'historySave':{
    if(b.id){const item=background.find(r=>r.id===b.id&&r.member===uid);Object.assign(item,b,{member:uid,category:item.category});}
    else background.unshift({...b,id:'history'+ ++serial,member:uid});
    break;
   }
   case 'historyDelete':{
    const at=background.findIndex(r=>r.id===b.id&&r.member===uid);if(at>=0)background.splice(at,1);break;
   }
   case 'projectEdit':if(e?.owner!==uid||e.kind!=='Portfolio')throw Error('Project unavailable.');Object.assign(e,b,{owner:uid,kind:'Portfolio'});break;
   case 'profile':Object.assign(profile(uid),b,{id:uid});break;
   case 'company':
    if(!company(uid))companies.unshift({id:uid});
    Object.assign(company(uid),b,{id:uid});break;
   case 'browse':{
    let rows;
    const rank=(a,c)=>b.sort==='days'?(a.days??a.lead_days??Infinity)-(c.days??c.lead_days??Infinity):b.sort==='price'?
      (a.currency||a.price_unit||'ZZZ').localeCompare(c.currency||c.price_unit||'ZZZ')||(a.amount??a.guide_price??Infinity)-(c.amount??c.guide_price??Infinity):0;
    if(b.view==='Inbox'&&b.compare){
     const brief=listing(b.entryId);
     if(brief?.owner!==uid||brief.kind!=='Request')throw Error('Private listing');
     rows=threads.filter(r=>r.entry===brief.id&&(!b.shortlist||r.stage==='Shortlisted')).map(expandThread).sort(rank);
     return {brief,rows:rows.slice(b.offset,b.offset+12),more:rows.length>b.offset+12,counts:counts()};
    }
    if(b.view==='Network')rows=people;
    else if(b.view==='Companies')rows=companies;
    else if(b.view==='Inbox'&&b.direct)rows=[...direct].map(([id,d])=>({id,name:profile(id).name,created_at:ago(0),...d.rows.at(-1)}));
    else if(b.view==='Inbox')rows=threads.filter(r=>(!b.stage||r.stage===b.stage)&&(!b.entryId||b.entryId===r.entry)&&(!b.projects||r.chosen&&(!b.turn||(b.turn==='complete'?r.stage==='Completed':r.stage==='In progress'&&r.pending_review===(b.turn==='review'))))).sort((a,b)=>b.activity_at.localeCompare(a.activity_at)).map(expandThread);
    else rows=posts.filter(item=>{
     if(b.entryId&&item.id!==b.entryId)return false;
     if(b.following&&!profile(item.owner).follows?.length)return false;
     if(b.companyId&&b.companyId!==item.company)return false;
     if(b.specialty&&!(item.title+' '+item.details).toLowerCase().includes(b.specialty.toLowerCase()))return false;
     if(b.mine&&item.owner!==uid)return false;
     if(b.owner&&item.owner!==b.owner)return false;
     if(b.view==='Saved')return tracking.has(item.id);
     if(b.track_type&&item.track_type!==b.track_type||b.track_mode&&item.track_mode!==b.track_mode||b.courses&&!item.lessons?.length)return false;
     if(b.shelf==='saved'&&!tracking.has(item.id))return false;
     if(b.shelf==='activity'&&!(b.view==='Academy'?progress.has(item.id):threads.some(t=>t.entry===item.id&&t.sender===uid)))return false;
     if(!b.mine&&!b.owner&&!['saved','activity'].includes(b.shelf)&&item.closed)return false;
     if(b.view==='Marketplace')return ['Request','Service','IP'].includes(item.kind)&&(!b.category||item.kind===b.category||b.category==='Suppliers'&&item.kind!=='Request')&&(!b.market_area||item.market_area===b.market_area)&&(!b.unit||item.price_unit===b.unit)&&(!b.firms||item.company);
     return b.view==='Home'||b.view===item.kind;
    }).map(expand);
    if(b.view==='Network'&&b.discipline)rows=rows.filter(r=>r.discipline===b.discipline);
    if(b.search)rows=rows.filter(row=>Object.values(row).join(' ').toLowerCase().includes(b.search.toLowerCase()));
    const own=profile(uid);
    if(b.view==='Marketplace')rows.sort(rank);
    const skills=own.skills.split(',').map(x=>x.trim().toLowerCase());
    const peers=people.filter(p=>p.id!==uid&&!p.follows?.length&&!direct.get(p.id)?.blocked).map(p=>{
      const skill=p.skills.split(',').map(t=>t.trim()).find(t=>skills.includes(t.toLowerCase()));
      return {...p,reason:skill?'Shared skill · '+skill:'Explore the network'};
    });
    if(b.personalized){
      rows=rows.filter(r=>!direct.get(r.owner)?.blocked).map(r=>{
        const text=(r.title+' '+r.details).toLowerCase();
        const skill=skills.find(t=>t.length>1&&text.includes(t));
        const reason=r.owner===uid?'':r.profiles.follows?.length?'You follow this member':skill?'Matches '+skill:'';
        return {...r,reason};
      }).sort((a,b)=>Number(!!b.reason)-Number(!!a.reason));
    }
    return {background:background.filter(r=>r.member===b.owner),rows:b.explore?[]:rows.slice(b.offset,b.offset+12),more:!b.explore&&rows.length>b.offset+12,counts:counts(),spotlight:{
     following:people.filter(p=>p.follows?.length).length,people:peers,firms:companies.filter(c=>c.id!==uid),picks:rows.filter(p=>p.owner!==uid&&!p.closed&&!['Post','Portfolio'].includes(p.kind)).slice(0,6)}};
   }
   case 'publish':posts.unshift(entry('p'+ ++serial,b.kind,uid,b.title,b.details,b.company==='yes'?uid:null));
    Object.assign(posts[0],{track_type:b.track_type,track_mode:b.track_mode,track_place:b.track_place,track_note:b.track_note,market_area:b.market_area,price_unit:b.guide_price?b.price_unit:null,guide_price:b.guide_price||null,lead_days:b.lead_days||null,deliverables:b.deliverables,license_terms:b.license_terms,created_at:ago(0),illustration:b.illustration,alt_text:b.alt_text,snippet:b.snippet,contribution:b.contribution,tooling:b.tooling,outcome:b.outcome,link:b.link||''});
    if(b.kind==='Academy'&&b.lessons)posts[0].lessons=b.lessons.split(/^---[ \t]*\r?$/m).map(v=>v.trim());
    break;
   case 'lesson':{
    if(!e?.lessons?.length)throw Error('Course unavailable.');
    if(e.owner===uid)return {lessons:e.lessons,enrolled:0,finished:0};
    if(b.step===-1&&!progress.has(e.id)&&!e.closed)progress.set(e.id,0);
    if(!progress.has(e.id))throw Error('Enroll first.');
    if(b.step===progress.get(e.id)&&b.step<e.lessons.length)progress.set(e.id,b.step+1);
    const done=progress.get(e.id);
    tracking.set(e.id,done===e.lessons.length?'Completed':'Learning');
    return {lessons:e.lessons,done};
   }
   case 'simulateDelivery':case 'project':{
    const item=listing(t.entry),buyer=item.owner===uid,sim=action==='simulateDelivery';
    if(!t.amount||(!sim&&b.expected!==t.checkpoint)||t.stage==='Completed')throw Error('Step unavailable.');
    let body;
    if(b.operation==='select'&&buyer&&!item.closed&&['New','Shortlisted'].includes(t.stage)){
     for(const other of threads)if(other.entry===t.entry&&other!==t)other.stage='Declined';
     t.selected_at=ago(0);item.closed=item.assigned=t.chosen=true;t.stage='In progress';
     body='Proposal selected. Work can begin.';
    }else if(t.chosen&&!t.pending_review&&((sim&&buyer)||(!buyer&&b.operation==='submit'))){
     t.pending_review=true;body='Submitted for review · '+t.plan[t.checkpoint]+'\n'+(sim?'Sample delivery from Sam. I reviewed the lab exercises and documented missing coverage checks.':b.note);
    }else if(t.chosen&&t.pending_review&&buyer&&['approve','revise'].includes(b.operation)){
     t.pending_review=false;
     body=(b.operation==='approve'?'Approved':'Changes requested')+' · '+t.plan[t.checkpoint]+'\n'+b.note;
     if(b.operation==='approve'&&++t.checkpoint===t.plan.length)t.stage='Completed';
    }else throw Error('Step unavailable.');
    t.activity_at=ago(0);t.replies.push({author:sim?t.sender:uid,body,created_at:t.activity_at});break;
   }
   case 'track':if(b.status)tracking.set(b.id,b.status);else tracking.delete(b.id);break;
   case 'close':case 'reopen':e.closed=action==='close';break;
   case 'remove':posts=posts.filter(x=>x!==e&&x.repost_of!==b.id);threads=threads.filter(x=>x.entry!==b.id);tracking.delete(b.id);break;
   case 'reply':{
    if(threads.some(x=>x.sender===uid&&x.entry===e.id))throw Error('Already submitted. Check your inbox.');
    const date=new Date().toISOString();
    threads.unshift({id:'t'+ ++serial,entry:e.id,sender:uid,amount:b.amount,currency:b.currency,days:b.days,plan:b.plan?.split(/\r?\n/).filter(Boolean),portfolio_url:b.portfolio_url,checkpoint:0,chosen:false,pending_review:false,message:b.message,stage:'New',created_at:date,activity_at:date,replies:[],receipts:[]});break;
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
