'use strict';
window.identityJourney=(()=>{
 const roles=['New to semiconductors','Student','Chip designer','Verification engineer','Researcher or educator','Founder','Company representative','Recruiter','Investor','Other professional'];
 const goalsList={
 learn:['Learn from scratch','Academy','Start with digital logic','Build your first gate and work through its truth table.'],
 grow:['Sharpen my engineering skills','Academy','Explore engineering courses','Find a learning resource for the next skill on your list.'],
 find:['Find a chip designer','Marketplace','Explore the Marketplace','Browse engineering services or post a non-confidential brief.'],
 offer:['Offer design services','Profile','Build your portfolio','Show a design, explain your contribution and share test results.'],
 ip:['Source semiconductor IP','Marketplace','Explore IP cores','Compare interfaces, licensing terms and deliverables.'],
 job:['Find work or an internship','Careers','Explore opportunities','Look for roles that match your technical interests.'],
 hire:['Recruit engineers','Network','Find engineers','Browse member profiles by discipline and specialization.'],
 research:['Collaborate on research','Network','Meet collaborators','Find members working on similar problems.'],
 network:['Meet industry peers','Network','Explore the network','Meet peers through their projects and skills.'],
 teach:['Teach or mentor','Academy','Visit Academy','Share a course or a resource with learners.'],
 supply:['Offer industry services','Industry','Explore suppliers','List your engineering capabilities and regions served.'],
 invest:['Explore semiconductor companies','Companies','Browse companies','Explore company profiles and the work they share.']
 };
 const topics={
 learn:['Digital logic','Circuit basics','FPGA','Python','Verilog','Computer architecture'],
 find:['RTL design','Verification','Analog design','FPGA','Physical design','IP integration'],
 job:['RTL','Verification','Physical design','Analog design','Firmware','Test engineering'],
 invest:['EDA','Foundries','AI accelerators','Chiplets','Power electronics','Photonics'],
 supply:['Fabrication','Packaging','Testing','EDA','Materials','Equipment'],
 offer:['RTL','SystemVerilog','UVM','FPGA','Physical design','Analog design']
 };
 const questions=[
 ['What would you like to build?','Your starting point'],['Institution','Course and graduation year'],
 ['Design specialization','Tools and years of experience'],['Verification focus','Tools and years of experience'],
 ['Institution or lab','Teaching or research focus'],['Company or project','Industry and hiring needs'],
 ['Organization','Position and industry'],['Organization','Roles you recruit for'],
 ['Investment focus','Preferred company stage'],['Occupation','Area of interest']
 ];
 let draft={},demo=false,step=1,existing=false;
 const val=k=>esc(draft[k]||'');
 const action=(a,label,id='',cls='')=>btn('setup'+a,label,id,cls);
 const input=(k,label,max=80,options='')=>'<label>'+esc(label)+'<input name="'+k+'" maxlength="'+max+'" value="'+val(k)+'" '+options+'></label>';
 const meter=(i,title)=>'<div class="journey-step"><span>'+title+'</span><span>0'+i+' / 06</span></div><div class="journey-progress" aria-hidden="true">'+Array.from({length:6},(_,j)=>'<i class="'+(j<i?'filled':'')+'"></i>').join('')+'</div>';
 function clear(){draft={};demo=false;existing=false;step=1}
 function registration(){
  const root=$('.access-screen');root.classList.add('joining');
  const invitation=root.querySelector('input[name=invitation]');
  root.querySelector('.section-index').textContent=invitation?'Private cohort':'Create account';
  root.querySelector('h1').textContent='Join SAGE';
  root.querySelector('.access-intro').textContent=!invitation?'Start with your email. Then choose what you want to do on SAGE and review your profile before publishing.':'Use your private invitation to get started. Next, you’ll choose how to introduce yourself.';
  root.querySelector('input[name=username]').autocomplete='email';
  if(!invitation)return;
  invitation.autocomplete='one-time-code';
  root.querySelector('form').insertAdjacentHTML('afterend','<a class="preview-link" href="/app/?preview=1">Preview setup with a sample profile →</a>');
 }
 function preview(){
  clear();demo=true;
  draft={first:'Ada',last:'Okafor',name:'Ada Okafor',handle:'ada_logic',role:'Chip designer',interests:['offer'],focus:'Digital design',experience:'3 years · SystemVerilog',skills:'RTL, FPGA, SystemVerilog',headline:'Digital design engineer',location:'Lagos, Nigeria',bio:'I build and verify small digital systems for low-power sensors.'};
  show(1);
 }
 async function resume(){
  const saved=await api('setup',{op:'read'});
  clear();existing=!!me.profile;
  if(saved.draft)draft=saved.draft;
  else{
   const p=me.profile||{},names=(p.name||'').trim().split(/\s+/);
   draft={first:names[0],last:names.slice(1).join(' '),handle:saved.handle||'',interests:[],...saved.settings};
   for(const key of ['name','headline','skills','location','website','bio','photo'])draft[key]=p[key]||'';
  }
  stopInbox();modal.close();nav.innerHTML='';account.innerHTML='';
  show(draft.step||1);
 }
 function show(n){
  step=n;draft.step=n;
  const list=draft.interests||[],primary=list[0],choices=topics[primary]||topics.offer;
  const qs=questions[roles.indexOf(draft.role)]||questions[9];
  let title,sub,body='',next='Continue →',tag;
  if(n===1){
   title='What’s your name?';tag='Identity';sub='Your display name and @username are how other members will find you.';
   body='<div class="journey-pair">'+input('first','First name',40,'required autocomplete="given-name"')+input('last','Last name',39,'required autocomplete="family-name"')+'</div>'+
    input('handle','Profile username',24,'required pattern="[A-Za-z][A-Za-z0-9_]{2,23}" autocomplete="off" autocapitalize="none" spellcheck="false"')+
    '<p class="journey-hint">Start with a letter. Use 3–24 letters, digits or underscores. Your sign-in stays separate.</p>'+
    input('birth','Date of birth (optional)',10,'type="date" autocomplete="off" min="1900-01-01" max="'+new Date().toISOString().slice(0,10)+'"')+
    '<p class="journey-hint">Private to your account. Your birth date never appears on your profile.</p>';
  }else if(n===2){
   title='What do you do?';tag='Background';sub='Choose the closest match. You can change it later.';
   body='<div class="journey-roles">'+roles.map((r,i)=>'<label><input type="radio" name="role" value="'+r+'" required '+(draft.role===r?'checked':'')+'><span>'+r+'</span></label>').join('')+'</div>';
  }else if(n===3){
   title='Why are you here?';tag='Goals';sub='Choose one or more. Your first choice sets your starting point.';
   body='<div class="journey-goals">'+Object.entries(goalsList).map(([k,[name]])=>'<button type="button" data-action="setupGoal" data-id="'+k+'" aria-pressed="'+list.includes(k)+'"><span>'+name+'</span><b>'+(list.includes(k)?list.indexOf(k)+1:'+')+'</b></button>').join('')+'</div>';
  }else if(n===4){
   title=primary==='learn'?'What interests you?':primary==='find'?'What do you need?':'Where’s your focus?';tag='Interests';
   sub='Choose topics for your public profile. You can also add your own.';
   body='<div class="journey-topics">'+choices.map(t=>action('Topic',t,t)).join('')+'</div>'+input('skills','Skills or interests',240,'required minlength="2" placeholder="Separate topics with commas"')+
    '<p class="journey-private">Private preferences · optional</p>'+input('focus',primary==='find'?'What kind of project are you planning?':qs[0],90)+input('experience',primary==='find'?'What skills are you hiring for?':qs[1],80);
  }else if(n===5){
   title='Introduce yourself';tag='Profile';sub='This is what other members will see. Only your display name, headline and topics are required.';
   if(!draft.name)draft.name=[draft.first,draft.last].join(' ');
   if(!draft.headline)draft.headline=draft.role;
   body='<div class="journey-photo">'+face(draft)+'<label>Choose photo<input type="file" name="portraitFile" accept="image/jpeg,image/png,image/webp"></label></div>'+
    input('name','Display name',80,'required minlength="2"')+input('headline','Headline',120,'required minlength="3"')+
    input('location','City and country (optional)',100,'autocomplete="off"')+
    '<label>About you (optional)<textarea name="bio" rows="2" maxlength="800">'+val('bio')+'</textarea></label>'+
    input('website','Portfolio or website (optional)',500,'type="url" pattern="https://.+" placeholder="https://"');
   next='Review profile →';
  }else if(n===6){
   title='Ready to share?';tag='Review';sub='Only the details below will appear on your member profile.';
   body='<div class="journey-preview">'+face(draft)+'<h2>'+val('name')+'</h2><span>@'+val('handle')+'</span><p>'+val('headline')+'</p><p>'+val('location')+'</p><p>'+val('bio')+'</p>'+chips(draft.skills||'')+'<p>'+val('website')+'</p></div><p class="journey-hint">You can add education, work history and projects from Profile.</p>';
   next=demo?'Preview my workspace →':existing?'Save changes':'Publish my profile';
  }else{
   title='Welcome, '+(draft.first||'member');tag='Your workspace';sub='Here’s where to start based on your goals.';
   body='<div class="journey-routes">'+list.map(k=>{const [,dest,label,description]=goalsList[k];return '<button type="button" data-action="setupRoute" data-id="'+dest+'"><span><strong>'+label+'</strong><small>'+description+'</small></span>↗</button>'}).join('')+'</div>';
   next=demo?'Restart preview':'Go to feed →';
  }
  document.title=title+' · SAGE';
  view.removeAttribute('data-area');
  view.innerHTML='<section class="access-screen joining" data-journey="'+n+'">'+
   (demo?'<div class="sample-note">Preview only · Use fictional details</div>':'')+
   (n<7?meter(n,tag):'<span class="section-index">Your workspace</span>')+
   '<h1 tabindex="-1" id="access-title">'+esc(title)+'</h1><p class="access-intro">'+sub+'</p><p role="status" id="access-note" aria-live="polite"></p>'+
   form('setupNext',body,next)+
   '<div class="journey-nav">'+(n>1&&n<7?action('Back','← Back'):'')+(demo?'<a href="/app/">Exit preview</a>':n===7?'':action('Pause',existing?'Save and exit':'Save and sign out')+(existing?action('Discard','Cancel setup'):''))+'</div></section>';
  if(n===4)markTopics();
  $('#access-title').focus({preventScroll:true});window.scrollTo(0,0);
 }
 function markTopics(){
  const tags=$('.joining [name=skills]').value.toLowerCase().split(',').map(x=>x.trim());
  for(const b of view.querySelectorAll('.journey-topics button'))b.setAttribute('aria-pressed',String(tags.includes(b.dataset.id.toLowerCase())));
 }
 async function collect(){
  const f=$('.joining form');
  if(!f)return;
  const data=Object.fromEntries(new FormData(f));
  if(data.portraitFile?.size){data.image=data.portraitFile;await preparePhoto(data)}
  if(data.role&&data.role!==draft.role){draft.focus='';draft.experience=''}
  for(const key of ['first','last','handle','birth','role','skills','focus','experience','name','headline','location','bio','website','photo']){
   if(typeof data[key]==='string')draft[key]=data[key].trim();
  }
  draft.handle=(draft.handle||'').toLowerCase();
 }
 async function leave(destination){
  clear();section=destination;person=null;filters={};offset=0;
  history.replaceState({sageSection:section},'','/app/');
  await start();
 }
 async function actSetup(a,id){
  if(a==='setupEdit')return resume();
  if(a==='setupGoal'){
   const items=draft.interests,i=items.indexOf(id);
   if(i<0)items.push(id);else items.splice(i,1);
   for(const el of view.querySelectorAll('.journey-goals button')){
    const index=items.indexOf(el.dataset.id);
    el.setAttribute('aria-pressed',String(index>=0));el.querySelector('b').textContent=index<0?'+':index+1;
   }
   return;
  }
  if(a==='setupTopic'){
   const el=$('.joining [name=skills]'),items=el.value.split(',').map(t=>t.trim()).filter(Boolean);
   const i=items.findIndex(x=>x.toLowerCase()===id.toLowerCase());
   if(i<0)items.push(id);else items.splice(i,1);
   el.value=items.join(', ');markTopics();return;
  }
  if(a==='setupDiscard'){
   if(!confirm('Discard your unfinished setup? Your current profile will stay unchanged.'))return;
   await api('setup',{op:'discard'});return leave('Profile');
  }
  if(step===7){
   if(demo){
    if(a==='setupRoute'){notice('This would open '+id+' in your member workspace.');return}
    return preview();
   }
   return leave(a==='setupRoute'?id:'Home');
  }
  await collect();
  if(a==='setupBack')return show(step-1);
  if(a==='setupPause'){
   await api('setup',{op:'draft',details:draft});
   return existing?leave('Profile'):act('logout');
  }
  if(step===1&&(!draft.first||!draft.last||!/^[a-z][a-z0-9_]{2,23}$/.test(draft.handle)))throw Error('Enter your name and a valid username.');
  if(step===3&&!draft.interests.length)throw Error('Choose at least one goal.');
  if(step===4&&draft.skills.length<2)throw Error('Choose at least one topic.');
  if(step===6){
   if(!demo)await api('setup',{op:'finish',details:draft});
   return show(7);
  }
  if(!demo)await api('setup',{op:'draft',details:{...draft,step:step+1}});
  show(step+1);
 }
 document.addEventListener('change',async event=>{
  const el=event.target;
  if(el.name!=='portraitFile'||!el.files[0])return;
  const data={image:el.files[0]};
  try{
   await preparePhoto(data);
   if(el.isConnected&&el.files[0])$('.journey-photo .avatar').outerHTML=face(data);
  }catch(err){if(el.isConnected){el.value='';notice(err.message)}}
 });
 document.addEventListener('input',event=>{if(event.target.matches('.joining [name=skills]'))markTopics()});
 return {clear,registration,preview,resume,act:actSetup};
})();
