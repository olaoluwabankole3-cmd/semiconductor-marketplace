'use strict';
const orgUI=(()=>{
 const request=(op,params={})=>api('organization',{op,...params});
 const wrap=html=>openEditor('<section class="silicon organization">'+html+'</section>');
 const back=()=>btn('orgHub','← Engineering teams');
 const unit='<label>Department<select name="unit"><option>Design</option><option>Verification</option><option>Systems</option><option>Research</option></select></label>';
 const row=(heading,sub,actions)=>'<article><strong>'+esc(heading)+'</strong><small>'+esc(sub)+'</small>'+actions+'</article>';
 async function hub(){
  const {company,members,teams,projects}=await request('hub');
  const manager=company?.reviewed;
  const invited=teams.filter(t=>!t.accepted);
  center.orgInvites=invited.length;showTools();
  wrap('<small>Organizations / SAGE</small><h2>Engineering teams</h2>'+btn('plans','Plans & access')+
   (invited.length?'<h3>Team invitations</h3><p>Joining shares your name and role with the manager. You choose which project assignments to accept. An invitation is not an employment offer.</p>'+
    invited.map(t=>row(t.name,t.unit+' · '+t.job,btn('orgAccept','Join team',t.id,'primary')+btn('orgDecline','Decline',t.id))).join(''):'')+
   (company?'<h3>'+esc(company.name)+'</h3>'+(manager?btn('orgNew','New company project','','primary')+btn('navigate','Find engineers','Network')+'<p>Open a member’s Silicon Passport to invite them to your team. Assign accepted members inside a company project.</p>':'<p>Company review is required for invitations, editing and technical decisions.</p>')+
    (members.length?'<h3>Team roster</h3>'+members.map(m=>row(m.name,m.unit+' · '+m.job+(m.accepted?'':' · Invited'),btn('passport','Passport',m.id)+btn('orgRemove',m.accepted?'Remove':'Cancel invite',m.id))).join(''):''):
    '<p>Reviewed company pages can manage teams. You can join by invitation without a company page.</p>'+btn('navigate','Companies','Companies'))+
   (teams.some(t=>t.accepted)?'<h3>My teams</h3>'+teams.filter(t=>t.accepted).map(t=>row(t.name,t.unit+' · '+t.job+(t.reviewed?'':' · Review pending'),btn('orgLeave','Leave team',t.id))).join(''):'')+
   '<h3>Company projects</h3>'+btn('teamList','Shared projects & assignments'+(center.designInvites?' · '+center.designInvites:''))+
   (projects.map(p=>row(p.title,p.name+' · '+p.department+' · v'+p.head, '<span class="org-status">'+esc(p.status)+'</span>'+btn('teamOpen','Open →',p.id))).join('')||'<p>No company projects assigned yet.</p>'));
 }
 function create(){
  wrap(back()+'<h2>New company project</h2><p>Create a private circuit. Only assigned members who accept can see the design and revision history.</p>'+
   form('orgCreate',field('title','Project title',80,3)+unit+'<label>Design goal<select name="key">'+window.SageLogic.missions.map(m=>'<option value="'+m.key+'">'+m.title+'</option>').join('')+'</select></label>','Create project'));
 }
 function recruit(id,name){
  wrap(back()+'<h2>Invite '+esc(name||'member')+'</h2><p>Invite this member to '+esc(me.company?.name)+' through SAGE. Engineers edit circuits. Reviewers leave technical decisions. Project access requires a separate assignment.</p>'+
   form('orgSend',unit+'<label>Role<select name="role"><option>Engineer</option><option>Reviewer</option></select></label>','Send team invitation',id));
 }
 function review(r,passed){
  const o=r.org;
  if(!o)return '';
  const key=r.id+'|'+r.revision;
  return '<section class="organization">'+back()+'<h3>'+esc(o.department)+' · '+esc(o.role)+'</h3>'+
   (!o.active?'<p>Company review pending. This project is read-only.</p>':'')+
   (o.available.length?form('orgAssign','<label>Assign a team member<select name="peer">'+o.available.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name+' · '+x.role+' · '+x.unit)+'</option>').join('')+'</select></label><p>Accepting this assignment grants access to past revisions and team notes.</p>','Send assignment',r.id):'')+
   '<h3>Technical review · v'+r.revision+'</h3>'+
   (o.decisions.map(x=>row(x.verdict,x.name+' · '+stamp(x.created),'<p>'+esc(x.note)+'</p>')).join('')||'<p>No decision recorded for this revision.</p>')+
   (o.canReview?form('orgDecide','<label>Decision<select name="verdict"><option>Changes requested</option>'+(passed?'<option>Approved</option>':'')+'</select></label>'+
    (passed?'':'<p>All logic tests must pass before approval.</p>')+field('note','Review rationale · 10–500 characters',500,10,'','area')+'<p>One decision per reviewer per revision. A new save starts a new review.</p>','Record decision',key):'')+'</section>';
 }
 async function handle(action,id,data){
  switch(action){
   case 'orgHub':return hub();
   case 'orgNew':return create();
   case 'orgRecruit':return recruit(id,$('#editor [data-action=orgRecruit]')?.dataset.name);
   case 'orgSend':await request('invite',{id,unit:data.unit,role:data.role});pendingConfirmation='Team invitation sent.';return hub();
   case 'orgCreate':return act('teamOpen',(await request('create',data)).id);
   case 'orgAccept':await request('accept',{id});return hub();
   case 'orgDecline':await request('leave',{id});return hub();
   case 'orgRemove':case 'orgLeave':
    if(confirm('End this membership and revoke company project access? Previous contributions remain.')){
     await request(action==='orgLeave'?'leave':'remove',{id});return hub();
    }return;
   case 'orgAssign':await api('design',{op:'invite',id,peer:data.peer});pendingConfirmation='Assignment sent for acceptance.';return act('teamOpen',id);
   case 'orgDecide':{
    const [project,n]=id.split('|');
    if(!confirm('Record this decision for revision '+n+'? It cannot be edited.'))return;
    await request('decide',{id:project,revision:Number(n),verdict:data.verdict,note:data.note});
    pendingConfirmation='Decision recorded for revision '+n+'.';return act('teamOpen',project);
   }
  }
 }
 return {handle,review};
})();
