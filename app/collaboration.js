'use strict';
const teamUI=(()=>{
 const engine=window.SageLogic;
 const request=(op,params={})=>api('design',{op,...params});
 const wrap=html=>openEditor('<section class="silicon team">'+html+'</section>');
 const mission=key=>engine.missions.find(m=>m.key===key);
 let current,edit,invitee;
 const drafts=new Map();
 const home=()=>btn('teamList','← Shared projects');
 const select=(name,values,choice)=>'<label>'+name+'<select name="'+name+'">'+values.map(v=>'<option'+(v===choice?' selected':'')+'>'+v+'</option>').join('')+'</select></label>';
 const human=(r)=>r.owner===me.uid?'You':r.name;
 async function list(skip=0,peer=null){
  const {rooms}=await request('list',{skip});
  invitee=peer;
  const displayed=rooms.slice(0,30).filter(r=>!peer||(r.owner===me.uid&&!r.department));
  wrap('<small>SAGE / Private collaboration</small><h2>'+(peer?'Choose a project':'Shared projects')+'</h2>'+
   (peer?'<p>The member will see the project title and mission. Accepting gives access to all revisions and team discussions.</p>':'<p>Only accepted contributors can open a design. Invite from a member’s profile.</p>')+
   btn('teamNew','New shared project +','','primary')+
   (displayed.map(r=>'<article><small>'+esc(mission(r.task).title)+' · '+esc(human(r))+(r.department?' · Company / '+esc(r.department):'')+(r.active?' · v'+r.head:' · Invitation')+'</small><h3>'+esc(r.title)+'</h3>'+
    (peer?btn('teamInvite','Invite to project',r.id):r.active?btn('teamOpen','Open project →',r.id):
     '<p>Members can see your name, saved work and notes. Contributions remain if you leave.</p>'+btn('teamAccept','Accept',r.id,'primary')+btn('teamDecline','Decline',r.id))+'</article>').join('')||'<p>No projects here yet.</p>')+
   (skip?btn('teamPage','Previous',skip-30):'')+(rooms.length>30?btn('teamPage','Next',skip+30):''));
 }
 function create(){
  wrap(home()+'<h2>New shared project</h2><p>Start with an empty circuit. Keep proprietary designs and confidential information out.</p>'+
   form('teamCreate',field('title','Project name',80,3)+'<label>Design goal<select name="key">'+engine.missions.map(m=>'<option value="'+m.key+'">'+m.title+'</option>').join('')+'</select></label>','Create private project'));
 }
 function preview(t,i){
  if(!t.gates.length)return '<p>Start with inputs '+[...t.m.pins].join(', ')+'. The last gate drives Y.</p>';
  const r=t.rows[i];
  return '<div class="dna-die"><div class="dna-readout"><span>'+t.passed+' / '+t.rows.length+' passed</span><span>Y = '+r.out+' · Target '+r.expected+'</span></div>'+
   window.SageTopology.diagram(t,i,'')+'</div><div class="team-pins">'+[...t.m.pins].map((k,j)=>btn('teamPin',k+' '+r.input[j],i^(1<<(t.m.pins.length-j-1)),r.input[j]==='1'?'primary':'')).join('')+'</div>'+
   (t.ok?'<p>All input combinations passed.</p>':btn('teamPin','Inspect a failing input',t.rows.findIndex(x=>!x.pass)));
 }
 async function room(id,revision=null,skip=0){
  const r=await request('read',{id,revision,skip});
  current=r;edit=null;
  const owner=r.owner===me.uid,m=mission(r.task),latest=r.head===r.revision;
  wrap(home()+'<h2>'+esc(r.title)+'</h2><small>'+m.title+' · Revision '+r.revision+' of '+r.head+'</small>'+
   '<p>'+esc(r.summary)+' · '+esc(r.author||'Former member')+' · '+esc(stamp(r.created))+'</p>'+
   (r.revision>1?btn('teamRevision','← Earlier',r.revision-1):'')+(latest?'':btn('teamRevision','Newer →',r.revision+1))+
   btn('teamOpen',latest?'Refresh':'Latest revision',id)+
   '<div id="team-preview">'+preview(engine.simulate(r.task,r.gates),0)+'</div>'+
   orgUI.review(r,engine.simulate(r.task,r.gates).ok)+
   ((!r.org||(r.org.active&&r.org.role!=='Reviewer'))?btn('teamEdit',latest?'Edit circuit':'Use this version as a draft','','primary')+
   (drafts.has(id)?btn('teamResume','Resume unsaved draft'):''):'')+
   '<h3>Discussion · v'+r.revision+'</h3>'+
   (r.org&&!r.org.active?'':form('teamNote',field('body','Technical note',800,1,'','area'),'Add note'))+
   r.notes.slice(0,10).map(n=>'<article><strong>'+esc(n.name)+'</strong> · <small>'+esc(stamp(n.created))+'</small><p>'+esc(n.body)+'</p></article>').join('')+
   (skip?btn('teamNotes','Newer notes',skip-10):'')+(r.notes.length>10?btn('teamNotes','Older notes',skip+10):'')+
   '<h3>Contributors</h3>'+r.people.map(p=>'<div class="team-peer"><span>'+esc(p.name)+(p.id===r.owner?' · Owner':p.accepted?'':' · Invited')+'</span>'+
    (owner&&p.id!==r.owner?btn('teamRemove',p.accepted?'Remove':'Cancel invite',p.id):'')+'</div>').join('')+
   (owner?(r.org?btn('orgHub','Manage team'):'<p>Open a member’s profile and choose Invite to project. Up to 12 contributors can join.</p>'+btn('navigate','Find members','Network'))+btn('teamDelete','Delete project'):btn('teamLeave','Leave project')));
 }
 function editor(){
  const t=engine.simulate(current.task,edit.gates),w=t.wires;
  wrap(btn('teamOpen','← Project',current.id)+'<h2>'+esc(current.title)+'</h2><small>Draft based on v'+edit.base+'</small><p>'+t.m.brief+'</p>'+
    (edit.base!==current.head?'<p>There is a newer revision. Compare it before saving.</p>'+btn('teamCompare','Compare changes'):'')+
    '<div id="team-preview">'+preview(t,0)+'</div>'+
    (edit.gates.length?btn('teamUndo','Undo gate'):'')+
    (edit.gates.length<t.m.limit?'<form data-action="teamGate"><div class="wire-picker">'+select('Gate',engine.ops,'AND')+select('Left',w,'A')+select('Right',w,edit.gates.length?w.at(-1):'B')+'</div><button class="primary">Add gate & test</button></form>':'<p>Gate limit reached. Undo a gate to change the design.</p>')+
    '<p>Incomplete circuits can be saved. Only saved revisions are shared with the team.</p>'+
    form('teamSave',field('summary','What changed?',200,3,edit.summary),'Save revision'));
 }
 function wiring(gates){
  return gates.map(([op,...pins],i)=>'G'+(i+1)+' = '+op+' ('+pins.join(', ')+')').join('\n')||'No gates';
 }
 async function compare(){
  const latest=await request('read',{id:current.id,revision:null,skip:0});
  current=latest;
  wrap('<h2>Compare revisions</h2><p>Another contributor saved changes. Your draft is still in this tab.</p>'+
   '<h3>Latest · v'+latest.head+'</h3><pre>'+esc(wiring(latest.gates))+'</pre><h3>Your draft · based on v'+edit.base+'</h3><pre>'+esc(wiring(edit.gates))+'</pre>'+
   btn('teamOpen','View latest',latest.id)+btn('teamRebase','Continue with my draft'));
 }
 async function handle(action,id,data){
  switch(action){
   case 'teamList':return list();
   case 'teamPage':return list(Number(id),invitee);
   case 'teamChoose':return list(0,id);
   case 'teamNew':return create();
   case 'teamCreate':{
    const r=await request('create',{content:data.title,key:data.key});
    if(invitee)return list(0,invitee);
    return room(r.id);
   }
   case 'teamInvite':
    if(confirm('Invite this member to edit the project and read all team notes?')){
     await request('invite',{id,peer:invitee});pendingConfirmation='Invitation added to the member’s notifications.';return room(id);
    }return;
   case 'teamAccept':case 'teamDecline':
    await request(action==='teamAccept'?'accept':'leave',{id});center.designInvites=Math.max(0,(center.designInvites||0)-1);showTools();
    return action==='teamAccept'?room(id):list();
   case 'teamOpen':return room(id);
   case 'teamRevision':return room(current.id,Number(id));
   case 'teamNotes':return room(current.id,current.revision,Number(id));
   case 'teamNote':await request('note',{id:current.id,revision:current.revision,content:data.body});return room(current.id,current.revision);
   case 'teamRemove':
    if(confirm('Revoke this member’s access? Saved revisions and notes remain.')){await request('remove',{id:current.id,peer:id});return room(current.id);}return;
   case 'teamDelete':case 'teamLeave':
    if(confirm(action==='teamDelete'?'Permanently delete this project, every revision and all team notes?':'Leave this project? Your contributions remain visible to the team.')){
     await request(action==='teamDelete'?'delete':'leave',{id:current.id});drafts.delete(current.id);current=edit=null;return list();
    }return;
   case 'teamEdit':
    if(drafts.has(current.id)&&!confirm('Replace the unsaved draft in this tab?'))return;
    edit={base:current.head,gates:current.gates.slice(),summary:current.revision===current.head?'':'Restore v'+current.revision};
    drafts.set(current.id,edit);return editor();
   case 'teamResume':edit=drafts.get(current.id);return editor();
   case 'teamPin':$('#team-preview').innerHTML=preview(engine.simulate(current.task,edit?edit.gates:current.gates),Number(id));return;
   case 'teamUndo':edit.gates.pop();return editor();
   case 'teamGate':edit.gates.push(data.Gate==='NOT'?['NOT',data.Left]:[data.Gate,data.Left,data.Right]);return editor();
   case 'teamCompare':return compare();
   case 'teamRebase':edit.base=current.head;return editor();
   case 'teamSave':{
    const res=await request('save',{id:current.id,revision:edit.base,content:data.summary,gates:edit.gates,key:current.task});
    if(res.conflict)return compare();
    drafts.delete(current.id);pendingConfirmation='Saved revision '+res.head+'.';return room(current.id);
   }
  }
 }
 document.addEventListener('input',e=>{if(edit&&e.target.form?.dataset.action==='teamSave')edit.summary=e.target.value;});
 document.addEventListener('change',e=>{if(e.target.name==='Gate'&&e.target.form?.dataset.action==='teamGate')e.target.form.elements.Right.disabled=e.target.value==='NOT';});
 return {handle,clear(){drafts.clear();current=edit=invitee=null;}};
})();
