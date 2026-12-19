'use strict';
const reputationUI=(()=>{
 const skills=['Digital logic','RTL design','Verification','FPGA','Physical design','Analog design','Embedded systems','Packaging'];
 const show=body=>openEditor('<section class="reputation">'+body+'</section>');
 const get=(op,params)=>api('reputation',{op,...params});
 const rule='<p>A specialist badge requires at least two members endorsing the same skill across at least two active projects. This is peer recognition, not professional certification.</p>';
 const options=selected=>'<label>Technical skill<select name="skill">'+skills.map(s=>'<option'+(selected===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label>';
 const badge=s=>'<span class="peer-skill'+(s.specialist?' specialist':'')+'">'+esc(s.skill)+(s.specialist?' · Specialist':'')+'</span> <small>'+s.peers+' peer'+(s.peers===1?'':'s')+' · '+s.projects+' project'+(s.projects===1?'':'s')+'</small>';
 const page=(rows,skip,action,key)=>'<div class="peer-pages">'+(skip?btn(action,'← Previous',key+'|'+(skip-10)):'')+(rows.length>10?btn(action,'Next →',key+'|'+(skip+10)):'')+'</div>';
 const profile=(id,name)=>btn('repPerson',name,id);
 async function history(id,skip){
  const r=await get('history',{id,skip});
  show('<small>Engineering reputation</small><h2>'+esc(r.name)+'</h2>'+
   (r.skills.map(s=>'<div class="skill-evidence">'+badge(s)+'</div>').join('')||'<p>No endorsed projects yet.</p>')+rule+
   btn('repFind','Find engineers by skill')+btn('passport','Silicon Passport',id)+
   '<h3>Contribution history</h3>'+(r.events.slice(0,10).map(e=>'<article><small>'+esc(stamp(e.created_at))+' · '+esc(({Project:'Published',Reviewed:'Reviewed another project',Endorsed:'Received endorsement',Feedback:'Received feedback'})[e.kind])+(e.skill?' · '+esc(e.skill):'')+'</small>'+btn('repProject',e.title+' →',e.id)+'</article>').join('')||'<p>Published projects and reviews will appear here.</p>')+page(r.events,skip,'repHistory',id));
 }
 async function project(id,skip){
  const r=await get('project',{id,skip});
  show('<small>Peer review / Technical portfolio</small><h2>'+esc(r.projectName||r.title)+'</h2>'+((me.cohort||r.privateCircuit)?'<small class="dna-id">'+esc(window.SageLogic.identity(r))+'</small>':'')+'<p>'+esc(r.details)+'</p>'+
   [r.contribution,r.tooling,r.outcome].filter(Boolean).map(t=>'<p>'+esc(t)+'</p>').join('')+
   (r.snippet?'<details><summary>Code and output</summary><pre>'+esc(r.snippet)+'</pre></details>':'')+external(r.link,'Evidence')+
   (r.canReview?'<details class="write-review"><summary>Review this project</summary><p>'+((me.cohort||r.privateCircuit)?'The owner and selected reviewers can see your name and feedback.':'Members can see your name and review.')+' Describe what you checked and give a concrete suggestion. Keep confidential details out.</p>'+
    form('repWrite','<input type="hidden" name="version" value="'+esc(r.version)+'">'+options()+field('note','Technical feedback · 30–600 characters',600,30,'','area')+
    '<label class="endorse"><input name="endorsed" type="checkbox"> Endorse this skill based on the project</label>',(me.cohort||r.privateCircuit)?'Save private review':'Publish review',id)+'</details>':'')+
   '<h3>Member reviews</h3>'+(r.reviews.slice(0,10).map(x=>'<article><small>'+esc(stamp(x.created_at))+'</small>'+profile(x.reviewer,x.name)+'<strong>'+esc(x.skill)+(x.endorsed?' · Endorsed':' · Feedback')+'</strong><p>'+esc(x.note)+'</p>'+
   (x.reviewer===me.uid||me.admin?btn('repRemove',x.reviewer===me.uid?'Withdraw review':'Remove review',x.id+'|'+id):'')+
   (x.reviewer!==me.uid?btn('repReport','Report review',x.id+'|'+id):'')+'</article>').join('')||'<p>No member reviews yet.</p>')+page(r.reviews,skip,'repProject',id));
 }
 async function find(skill,skip){
  const r=await get('find',{skill,skip});
  show('<small>Network / Peer endorsements</small><h2>Find engineers</h2>'+form('repSearch',options(skill),'Find by skill')+
   (r.people.slice(0,10).map(p=>'<article>'+profile(p.id,p.name)+'<p>'+esc(p.headline)+'</p>'+badge({...p,skill})+'<div>'+btn('repProject','View evidence',p.evidence)+btn('repHistory','History',p.id)+'</div></article>').join('')||'<p>No members have received an endorsement in this skill yet.</p>')+page(r.people,skip,'repFind',skill)+rule);
 }
 return async(action,raw,data)=>{
  const [id,other]=String(raw||'').split('|'),skip=Number(other||0);
  switch(action){
   case 'repPerson':modal.close();return act('person',id);
   case 'repHistory':return history(id,skip);
   case 'repProject':return project(id,skip);
   case 'repFind':return find(id||skills[0],skip);
   case 'repSearch':return find(data.skill,0);
   case 'repWrite':await get('write',{id,version:data.version,skill:data.skill,note:data.note,endorsed:data.endorsed==='on'});pendingConfirmation='Review published.';return project(id,0);
   case 'repRemove':if(confirm('Remove this review and its endorsement?')){await get('remove',{id});return project(other,0);}return;
   case 'repReport':await support();$('#editor [name=topic]').value='Report abuse';$('#editor textarea[name=message]').value='Review '+id+' on project '+other+' · ';return;
  }
 };
})();
