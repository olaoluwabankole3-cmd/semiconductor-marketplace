'use strict';
const missionUI=(()=>{
 const engine=window.SageLogic;
 let design,records=[],owner;
 const draft=new Map();
 const wrap=body=>openEditor('<section class="silicon">'+body+'</section>');
 const actions=()=>btn('missions','Missions')+btn('dnaBrowse','Chip DNA Explorer')+btn('passport','Silicon Passport',me.uid);
 const catalogue=()=>wrap('<small>SAGE / Digital logic</small><h2>Missions</h2><p>Wire a circuit, test it and add the result to your Silicon Passport. '+((me.cohort||me.privateCircuits)?'Saved designs are private until you select reviewers.':'Practice is private until you publish.')+'</p>'+
  btn('dnaBrowse','Chip DNA Explorer')+ ((me.cohort||me.privateCircuits)?'':btn('competitions','Competitions & teams →','','primary'))+engine.missions.map((m,i)=>'<button class="mission-choice" data-action="buildLogic" data-id="'+m.key+'"><span>0'+(i+1)+'</span><span>'+m.title+'<small>'+m.pins.length+' inputs · Up to '+m.limit+' gates</small></span>→</button>').join('')+
  btn('passport','My Silicon Passport →',me.uid));
 function select(name,options,value){
  return '<label>'+name+'<select name="'+name+'">'+options.map(x=>'<option'+(x===value?' selected':'')+'>'+x+'</option>').join('')+'</select></label>';
 }
 function table(test){
  return '<details class="logic-table"'+(test.ok?'':' open')+'><summary>'+test.passed+' / '+test.rows.length+' combinations passed</summary><table><thead><tr><th>'+[...test.m.pins].join(' ')+'</th><th>Target</th><th>Output</th></tr></thead><tbody>'+
  test.rows.map(r=>'<tr><td>'+[...r.input].join(' ')+'</td><td>'+r.expected+'</td><td class="'+(r.pass?'correct':'')+'">'+(r.out===null?'—':r.out+(r.pass?' ✓':' ×'))+'</td></tr>').join('')+'</tbody></table></details>';
 }
 function build(key){
  design=engine.simulate(key,draft.get(key)||[]);
  const {m,gates,wires,ok}=design;
  const prev=wires.at(-1);
  wrap(btn('missions','← Missions')+'<h2>'+m.title+'</h2><p>'+m.brief+'</p>'+
   '<div class="logic-stack"><small>'+gates.length+' / '+m.limit+' gates · Last gate drives Y</small>'+
   (gates.map(([op,a,b],i)=>'<div>G'+(i+1)+' ← '+op+' ('+[a,b].filter(Boolean).join(', ')+')</div>').join('')||'<div>Inputs · '+[...m.pins].join(' &nbsp; ')+'</div>')+'</div>'+
   (gates.length?btn('undoGate','Undo last gate'):'')+
   (ok?'<h3>All inputs passed</h3><p>'+((me.cohort||me.privateCircuits)?'Only you can see this circuit until you select reviewers in Silicon Passport.':'Members will see your circuit and explanation in your portfolio and feed. Share only your own work.')+'</p>'+
     form('publishLogic',((me.cohort||me.privateCircuits)?field('projectName','Project name',72,3):'')+field('details','How does your design work? (10+ characters)',500,10,'','area'),(me.cohort||me.privateCircuits)?'Save privately':'Publish to Silicon Passport',key):
    (gates.length<m.limit?'<form data-action="addGate"><div class="wire-picker">'+select('Gate',engine.ops,'AND')+select('Left',wires,'A')+select('Right',wires,gates.length?prev:'B')+'</div><button class="primary">Add gate & test</button></form>':'<p>Gate limit reached. Undo a gate to try another path.</p>')+
    '<details><summary>Show a hint</summary><p>'+m.hint+'</p></details>')+table(design));
 }
 function proofButton(row){
  const result=engine.inspect(row);
  return result?btn('inspectLogic','Chip DNA · '+result.passed+'/'+result.rows.length+' passed →',row.id,'dna-key'):'';
 }
 async function passport(id,skip=0){
  const data=await api('passport',{id,skip});
  records=data.items;owner=id;
  wrap('<small>SAGE / Digital logic</small><h2>Silicon Passport</h2><p>Each circuit is tested again when viewed. Checks cover logic outputs only. Authorship, timing and physical silicon are unverified.</p>'+
   (data.name?'<h3>'+esc(data.name)+'</h3>':'')+(id!==me.uid&&me.company?.reviewed_at?'<button data-action="orgRecruit" data-id="'+esc(id)+'" data-name="'+esc(data.name)+'">Invite to company team</button>':'')+
   ((me.cohort||me.privateCircuits)?'<p>Only the owner and selected reviewers can see each project and its reviews.</p>':level(data.progress)+btn('repHistory','Engineering reputation',id)+btn('competitions','Competitions & teams →'))+(records.map(r=>'<article><strong>'+esc(r.projectName||r.title)+'</strong>'+((me.cohort||me.privateCircuits)?'<small class="dna-id">'+esc(engine.identity(r))+'</small>':'')+'<p>'+esc(r.details)+'</p>'+proofButton(r)+
    ((me.cohort||me.privateCircuits)?btn('repProject','Project and reviews',r.id)+(r.owner===me.uid?btn('projectAccess','Manage reviewers',r.id):''):'')+'</article>').join('')||((me.cohort||me.privateCircuits)?'<p>No private projects to show here.</p>':'<p>No passing circuits on this page.</p>'))+
   (skip?btn('passportPage','Newer',skip-12):'')+(data.more?btn('passportPage','Older',skip+12):'')+btn('missions','Explore missions →'));
 }
 let rounds=[],room,eligible=false;
 const mission=k=>engine.missions.find(m=>m.key===k);
 const arena=(op,extra={})=>api('arena',{op,...extra});
 function level(p){
  if(!p)return '';
  return '<div class="logic-stack"><small>Digital logic · '+(p.level==='Unranked'?'Unranked':'Level '+esc(p.level))+'</small><div>'+p.solved.length+' / '+engine.missions.length+' missions solved</div>'+
   p.solved.map(s=>'<div>'+esc(mission(s.key).title)+'<b>'+s.gates+' gates</b></div>').join('')+'</div>'+
   '<p>Levels I, II and III require 1, 3 and 5 distinct passing designs. Only the lowest gate count per mission counts.'+(p.limited?' Based on the latest 250 active designs.':'')+'</p>';
 }
 const boardKey=(id,title,subtitle)=>'<button class="mission-choice" data-action="board" data-id="'+esc(id)+'"><span>↗</span><span>'+esc(title)+'<small>'+esc(subtitle)+'</small></span>→</button>';
 async function hub(){
  ({rounds,eligible}=await arena('list'));
  wrap(btn('missions','← Missions')+'<h2>Competitions</h2><p>Opt in with a published design. Fewer gates rank higher. Equal counts share a place.</p>'+
   boardKey('relay','Full adder relay','Two members · Sum + Carry')+
   '<h3>Company challenges</h3>'+ (rounds.map(r=>boardKey(r.id,r.name,mission(r.task).title+' · '+r.offer)).join('')||'<p>No company rounds are open.</p>')+
   (eligible&&!rounds.some(r=>r.sponsor===me.uid)?btn('hostForm','Host a challenge') : !eligible?'<p>Reviewed company pages can host a 14-day challenge.</p>':'')+
   '<h3>Solo standings</h3>'+engine.missions.map(m=>boardKey(m.key,m.title,'Up to '+m.limit+' gates')).join(''));
 }
 function hostForm(){
  wrap(btn('competitions','← Competitions')+'<h2>Host a challenge</h2><p>One open round per reviewed company. Your page will be listed for 14 days. Offer the selected opportunity to participants through SAGE messages. Review entries before the deadline. Closing the round or changing the company page removes its standings.</p>'+
   form('hostRound','<label>Mission<select name="task">'+engine.missions.map(m=>'<option value="'+m.key+'">'+m.title+'</option>').join('')+'</select></label>'+
   select('Opportunity',['Portfolio feedback','Mentor conversation'])+'<label><input class="host-check" type="checkbox" name="accept" required> I can provide this opportunity on behalf of my company.</label>','Open company round'));
 }
 const memberLink=p=>btn('arenaProfile',p.name+(p.member===me.uid?' (you)':''),p.member);
 async function board(id){
  const state=await arena('read',{room:id});
  room=id;
  const relay=id==='relay',host=rounds.find(r=>r.id===id),own=host?.sponsor===me.uid;
  const best=key=>state.solved.find(x=>x.key===key);
  const enter=(key,text,partner='')=>best(key)?btn('enterRound',text+' · '+best(key).gates+' gates',best(key).id+'|'+partner,'primary'):btn('buildLogic','Build '+mission(key).title,key);
  wrap(btn('competitions','← Competitions')+'<h2>'+(relay?'Full adder relay':mission(state.task).title)+'</h2>'+
   (host?'<div class="logic-stack"><small>Hosted by '+esc(host.name)+'</small><div>'+esc(host.offer)+'</div><div>Ends '+esc(new Date(host.ends).toLocaleString())+'</div></div><p>The company manages this offer. Participation does not guarantee a response or employment.</p>'+
    (own?btn('endRound','Close company round'):btn('dm','Message host',host.sponsor)):'')+
   '<p>'+(relay?'Start with a Sum bit design and invite any eligible member to complete it with Carry. Lowest combined gate count wins.':'The fewest gates lead. Tied designs share a rank.')+'</p>'+
   (own?'':state.entered?btn('leaveRound','Withdraw entry'):'<p>Entering lists your name and gate count. Your best active circuit is selected when you enter. Withdraw at any time.</p>'+enter(state.task,relay?'Open a team':'Enter my design'))+
   (relay&&!state.entered?'<h3>Looking for a partner</h3>'+(state.open.map(p=>'<article>'+memberLink(p)+' · '+p.gates+' gates<br>'+enter('carry','Join with Carry',p.slot)+'</article>').join('')||'<p>No open teams yet.</p>'):state.open.some(p=>p.member===me.uid)?'<p>Your Sum bit is waiting for a partner.</p>':'')+
   '<h3>Standings · '+state.total+'</h3>'+(state.ranked.map(x=>'<article class="standing"><strong>#'+x.rank+'</strong><div>'+x.members.map(memberLink).join(' + ')+'</div><b>'+x.gates+' gates</b></article>').join('')||'<p>No completed entries yet.</p>')+
   (state.total>25?'<p>Showing the first 25 entries and your result.</p>':'')+btn('board','Refresh',id));
 }
 async function handle(action,id,data){
  switch(action){
   case 'competitions':return hub();
   case 'board':return board(id);
   case 'arenaProfile':modal.close();return act('person',id);
   case 'hostForm':return hostForm();
   case 'hostRound':if(!data.accept)return;await arena('host',{task:data.task,offer:data.Opportunity});return hub();
   case 'endRound':if(confirm('Remove this company round and all standings? Published designs remain.')){await arena('end',{room});return hub();}return;
   case 'leaveRound':if(confirm('Withdraw your entry? A relay partner may need to pair again. Your portfolio remains.')){await arena('leave',{room});return board(room);}return;
   case 'enterRound':{
    const [project,slot]=id.split('|');
    await arena('enter',{room,project,partner:slot||null});return board(room);
   }
   case 'projectAccess':case 'grantReviewer':case 'revokeReviewer':{
    const [project,peer]=id.split('|');
    const op={projectAccess:'access',grantReviewer:'add',revokeReviewer:'revoke'}[action];
    const {people}=await api('projectAccess',{op,id:project,peer});
    wrap(btn('passport','← Silicon Passport',me.uid)+'<h2>Manage reviewers</h2><p>'+esc(records.find(r=>r.id===project)?.projectName||'Private project')+' · '+esc(engine.identity(records.find(r=>r.id===project)||{id:project}))+'</p>'+
     '<p>Selected reviewers can replay the project and see all reviews. Removing a reviewer ends access but keeps their feedback.</p>'+
     (people.map(p=>'<article><strong>'+esc(p.name)+'</strong><p>'+esc(p.headline)+'</p><small class="cohort-id">Member ID '+esc(p.id)+'</small><div>'+
       btn(p.selected?'revokeReviewer':'grantReviewer',p.selected?'Remove access':'Grant access',project+'|'+p.id)+'</div></article>').join('')||'<p>No other profiles yet.</p>'));
    return;
   }
   case 'missions':return catalogue();
   case 'passport':return passport(id);
   case 'passportPage':return passport(owner,Number(id));
   case 'buildLogic':return build(id);
   case 'addGate':case 'undoGate':{
    const gates=design.gates.slice();
    if(action==='undoGate')gates.pop();
    else gates.push(data.Gate==='NOT'?['NOT',data.Left]:[data.Gate,data.Left,data.Right]);
    if(!engine.simulate(design.m.key,gates))throw Error('Check the gate inputs.');
    draft.set(design.m.key,gates);return build(design.m.key);
   }
   case 'publishLogic':{
    await api(action,{key:id,gates:design.gates,details:data.details,...((me.cohort||me.privateCircuits)?{projectName:data.projectName}:{})});
    draft.delete(id);modal.close();if((me.cohort||me.privateCircuits))return passport(me.uid);pendingConfirmation='Circuit published to your Silicon Passport.';
    return act('tab','Profile');
   }
   case 'inspectLogic':{
    const row=(modal.open?records:feedRows).find(r=>r.id===id);
    const test=engine.inspect(row);
    if(!test)throw Error('Circuit unavailable. Refresh this page.');
    return chipExplorer.inspect(row);
   }

  }
 }
 document.addEventListener('change',e=>{
  const f=e.target.form;
  if(f?.dataset.action==='addGate'&&e.target.name==='Gate')f.elements.Right.disabled=e.target.value==='NOT';
 });
 return {actions,proofButton,handle,clear(){draft.clear();rounds=[];room=null;eligible=false;records=[];design=owner=null;chipExplorer.clear();}};
})();
