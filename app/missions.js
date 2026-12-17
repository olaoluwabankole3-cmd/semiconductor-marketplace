'use strict';
const missionUI=(()=>{
 const engine=window.SageLogic;
 let design,activeProof,records=[],owner;
 const draft=new Map();
 const wrap=body=>openEditor('<section class="silicon">'+body+'</section>');
 const actions=()=>btn('missions','Missions')+btn('passport','Silicon Passport',me.uid);
 const catalogue=()=>wrap('<small>SAGE / Digital logic</small><h2>Missions</h2><p>Wire a circuit, test it and add the result to your Silicon Passport. Practice is private until you publish.</p>'+
  engine.missions.map((m,i)=>'<button class="mission-choice" data-action="buildLogic" data-id="'+m.key+'"><span>0'+(i+1)+'</span><span>'+m.title+'<small>'+m.pins.length+' inputs · Up to '+m.limit+' gates</small></span>→</button>').join('')+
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
   (ok?'<h3>All inputs passed</h3><p>Members will see your circuit and explanation in your portfolio and feed. Share only your own work.</p>'+
     form('publishLogic',field('details','How does your design work? (10+ characters)',500,10,'','area'),'Publish to Silicon Passport',key):
    (gates.length<m.limit?'<form data-action="addGate"><div class="wire-picker">'+select('Gate',engine.ops,'AND')+select('Left',wires,'A')+select('Right',wires,gates.length?prev:'B')+'</div><button class="primary">Add gate & test</button></form>':'<p>Gate limit reached. Undo a gate to try another path.</p>')+
    '<details><summary>Show a hint</summary><p>'+m.hint+'</p></details>')+table(design));
 }
 function proofButton(row){
  const result=engine.inspect(row);
  return result?btn('inspectLogic','Chip DNA · '+result.passed+'/'+result.rows.length+' passed →',row.id,'dna-key'):'';
 }
 function inspect(index){
  const {test,row}=activeProof;
  const {m,gates,rows}=test,r=rows[index];
  wrap('<small>Chip DNA / Logic simulation</small><h2>'+m.title+'</h2><p>'+m.brief+'</p>'+
   '<div class="logic-stack"><small>Tap an input to toggle its value</small><div class="logic-pins">'+[...m.pins].map((pin,j)=>btn('toggleLogic',pin+' '+r.input[j],index^(1<<(m.pins.length-1-j)),r.input[j]==='1'?'on':'')).join('')+'</div>'+
   gates.map(([op,a,b],i)=>'<div>G'+(i+1)+' · '+op+' ('+[a,b].filter(Boolean).join(', ')+') <b>'+r.values['G'+(i+1)]+'</b></div>').join('')+
   '<div aria-live="polite">Output Y <b>'+r.out+'</b></div></div>'+table(test)+
   '<p>'+esc(row.details)+'</p>'+btn('comments','Discuss design',row.id)+btn('buildLogic','Try this mission',m.key));
 }
 async function passport(id,skip=0){
  const data=await api('passport',{id,skip});
  records=data.items;owner=id;
  wrap('<small>SAGE / Digital logic</small><h2>Silicon Passport</h2><p>Each circuit is tested again when viewed. Checks cover logic outputs only. Authorship, timing and physical silicon are unverified.</p>'+
   (records.map(r=>'<article><strong>'+esc(r.title)+'</strong><p>'+esc(r.details)+'</p>'+proofButton(r)+'</article>').join('')||'<p>No passing circuits on this page.</p>')+
   (skip?btn('passportPage','Newer',skip-12):'')+(data.more?btn('passportPage','Older',skip+12):'')+btn('missions','Explore missions →'));
 }
 async function handle(action,id,data){
  switch(action){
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
    await api(action,{key:id,gates:design.gates,details:data.details});
    draft.delete(id);modal.close();pendingConfirmation='Circuit published to your Silicon Passport.';
    return act('tab','Profile');
   }
   case 'inspectLogic':{
    const row=(modal.open?records:feedRows).find(r=>r.id===id);
    const test=engine.inspect(row);
    if(!test)throw Error('Circuit unavailable. Refresh this page.');
    activeProof={test,row};return inspect(0);
   }
   case 'toggleLogic':return inspect(Number(id));
  }
 }
 document.addEventListener('change',e=>{
  const f=e.target.form;
  if(f?.dataset.action==='addGate'&&e.target.name==='Gate')f.elements.Right.disabled=e.target.value==='NOT';
 });
 return {actions,proofButton,handle,clear(){draft.clear();records=[];activeProof=design=owner=null;}};
})();
