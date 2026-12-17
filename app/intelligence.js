'use strict';
const intelligenceUI=(()=>{
 const kit=window.SagePaths;
 let state,plan;
 const request=(op,data={})=>api('intelligence',{op,...data});
 const show=html=>openEditor('<section class="intel">'+html+'</section>');
 const control=()=>'<label>Private focus<select id="intel-focus"><option value="">Automatic</option>'+kit.tracks.map(([name])=>'<option'+(state.focus===name?' selected':'')+'>'+name+'</option>').join('')+'</select></label>'+btn('intelApply','Update focus');
 const proof=s=>[s.listed?'On profile':'',s.peers?s.peers+' endorsing member'+(s.peers===1?'':'s'):'',s.solved?s.solved+' simulated mission'+(s.solved===1?'':'s'):''].filter(Boolean).join(' · ')||'No matching evidence on SAGE';
 const skillRow=s=>'<article><strong>'+s.name+'</strong><span>'+esc(proof(s))+'</span></article>';
 function role(){
  show(btn('intelBack','← SAGE Intelligence')+'<h2>Compare a role</h2><p>Paste a job description to check for terms in eight semiconductor specialties. The text stays in this tab. Leave out confidential information.</p>'+
   '<label>Role description<textarea id="intel-role" rows="6" maxlength="12000" autocomplete="off" spellcheck="false"></textarea></label>'+
   btn('intelAnalyze','Compare with my profile','','primary')+'<div id="intel-result" aria-live="polite"></div>');
 }
 function analyze(){
  const raw=$('#intel-role').value,terms=kit.matches(raw);
  const rows=terms.map(({name,term})=>{
   const s=plan.signals.find(x=>x.name===name);
   return '<article><strong>'+name+'</strong><small>Matched “'+esc(term)+'”</small><span>'+esc(proof(s))+'</span>'+
    (!s.solved&&!s.peers?'<p>'+kit.tracks.find(x=>x[0]===name)[3]+'</p>':'')+'</article>';
  });
  $('#intel-result').innerHTML=rows.length?'<h3>Specialties mentioned</h3><p>These are keyword matches. A specialty match does not establish experience with every tool or meet a hiring requirement.</p>'+rows.join(''):'<p>No supported specialty found. Try a description mentioning RTL, FPGA or verification.</p>';
 }
 const goalActions={Learn:['Academy','Explore Academy'],Hire:['Network','Find engineers'],Source:['Marketplace','Find a design partner'],Careers:['Careers','Browse roles'],Teach:['Academy','Explore teaching resources'],Supply:['Marketplace','Find design briefs'],Design:['Profile','Open portfolio'],Explore:['Network','Explore members']};
 function display(){
  plan=kit.suggest(me.profile,state,center.library);
  const [area,label]=goalActions[me.profile.goal]||goalActions.Explore;
  const exercise=resources.find(x=>x[0]===plan.resource);
  const mission=window.SageLogic.missions.find(x=>x.key===plan.next);
  const proofRows=plan.signals.filter(s=>s.name===plan.name||s.listed||s.peers||s.solved);
  const people=state.people.slice(0,3).map(p=>'<article>'+btn('intelPerson',p.name,p.id)+'<span>'+esc(p.headline)+'</span><small>'+esc(p.reason)+'</small>'+btn('intelHide','Hide suggestion','person|'+p.id)+'</article>').join('');
  const opportunitiesList=state.picks.slice(0,3).map(p=>'<article><small>'+esc(opportunities[p.kind]||p.kind)+'</small>'+btn('intelPost',p.title,p.id)+'<span>'+esc(p.reason||'Recent listing')+'</span>'+btn('intelHide','Hide suggestion','listing|'+p.id)+'</article>').join('');
  show('<small>Private · SAGE Intelligence</small><h2>'+plan.name+'</h2><p>'+(state.focus?'You selected this focus.':state.evidence.length?'Based on an endorsed skill.':plan.signals.some(s=>s.listed)?'Based on your profile.':'A starting point for exploring chip design.')+' '+esc(goals[me.profile.goal]?.[0]||'Explore the community')+'</p>'+
    '<div class="intel-choice">'+control()+'</div><p class="intel-help">Focus changes For you, suggested people, opportunities and news. Latest stays chronological.</p>'+
    '<h3>Next step</h3><div class="intel-next"><strong>'+plan.name+' project</strong><p>'+plan.exercise+'</p>'+
    (mission?btn('buildLogic','Practice · '+mission.title,mission.key):'')+btn('navigate',label,area)+'</div>'+
    (exercise?'<article><small>'+(center.library?.[plan.resource]==='In progress'?'Continue learning':'Related resource')+'</small><strong>'+esc(exercise[3])+'</strong><p>'+esc(exercise[5])+'</p>'+external(exercise[6],exercise[4])+(center.library?.[plan.resource]?'':btn('intelSave','Save resource',plan.resource))+'</article>':'')+
    '<h3>My evidence</h3>'+proofRows.map(skillRow).join('')+(state.progress.limited?'<p>Simulation counts cover the latest 250 active circuit records.</p>':'')+
    btn('intelRole','Compare a role','','primary')+btn('passport','Silicon Passport',me.uid)+
    '<h3>People to follow</h3>'+(people||'<p>No new suggestions. Browse the network for more members.</p>')+
    '<h3>Open opportunities</h3>'+(opportunitiesList||'<p>No current suggestions. New listings will appear here.</p>')+
    (state.hidden?btn('intelRestore','Restore hidden suggestions · '+state.hidden):'')+
    '<details><summary>How this works</summary><p>SAGE matches topics using your private focus, profile, goals and endorsements on active projects. Follows and recency also affect the feed. Your passing circuits guide practice suggestions. Private messages, team notes and pasted role descriptions are excluded.</p></details>');
 }
 async function load(){
  state=await request('read');display();
 }
 async function change(op,payload){
  await request(op,payload);
  if(section==='Home')await render();
  return load();
 }
 async function handle(action,id){
  switch(action){
   case 'intel':return load();
   case 'intelApply':return change('focus',{focus:$('#intel-focus').value});
   case 'intelHide':{const [category,ref]=id.split('|');return change('hide',{category,id:ref});}
   case 'intelRestore':return change('restore');
   case 'intelSave':await api('library',{id,status:'Saved'});center.library={...center.library,[id]:'Saved'};display();return;
   case 'intelRole':return role();
   case 'intelAnalyze':return analyze();
   case 'intelBack':return display();
   case 'intelPerson':modal.close();return act('person',id);
   case 'intelPost':modal.close();return act('showPost',id);
  }
 }
 document.querySelector('dialog').addEventListener('close',()=>{const box=$('#intel-role');if(box)box.value='';});
 return {handle,clear(){state=plan=null;}};
})();
