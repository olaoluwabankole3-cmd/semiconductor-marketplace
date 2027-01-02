"use strict";(()=>{const $=id=>document.getElementById(id);let records=[],offset=0,more=false;const status=$("admin-status"),dash=$("dashboard"),signin=$("signin");const labels={"early_user":"Early user","founding_collaborator":"Founding collaborator","investor":"Investor","industry_partner":"Industry partner"};const statuses=["new","reviewing","contacted","closed"];async function api(action,data){const r=await fetch("/api/founder",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data}),cache:"no-store"});const d=await r.json();if(!r.ok){const e=Error(d.message||"Request failed");e.code=r.status;throw e;}if(action==="login"||action==="logout")window.sageSession?.();return d;}
let betaRevision=0;
function clearBeta(){
 betaRevision++;
 $('beta-grid').replaceChildren();$('beta-status').textContent='';
}
function betaCards(d){
 const rate=(part,total)=>total?Math.round(part*100/total)+'%':'—';
 return [
 ...(d.synthetic? [['Private projects',d.projects,'Unarchived'],['Private reviews',d.reviews,'By cohort members']]:[]),
 ['Registered members',d.registered,d.newMembers+' new in 7 days'],
 ['Profiles published',d.profiles,rate(d.profiles,d.registered)+' complete · '+(d.registered-d.profiles)+' pending'],
 ['Active contributors',d.active,'Last 7 days'],
 ['Returning contributors',d.returning,rate(d.returning,d.active)+' of active contributors'],
 ['Unresolved requests',d.openHelp,'Open or under review'],
 ['Blocked tasks',d.blocked,d.partial+' partial · '+d.completed+' completed']
 ];
}
async function loadBeta(){
 clearBeta();
 const rev=betaRevision;
 $('beta-status').textContent='Checking participation…';
 try{
  const data=await api('betaMetrics');
  if(rev!==betaRevision||dash.hidden)return;
  const tiles=betaCards(data).map(([label,count,hint])=>{
   if(!Number.isSafeInteger(count))throw Error('Missing metrics');
   const tile=document.createElement('div'),number=document.createElement('strong'),note=document.createElement('span');
   number.textContent=count;note.textContent=hint;tile.append(label,number,note);return tile;
  });
  $('beta-grid').replaceChildren(...tiles);
  $('beta-status').textContent='Updated '+new Date(data.asof).toLocaleString();
  if(data.synthetic){
   const q=data.synthetic;
   $('beta-status').textContent+=' · Participant counts exclude tests.';
   const qa=document.createElement('p');
   qa.textContent='Test activity only · '+q.registered+' members · '+q.profiles+' profiles · '+q.active+' active · '+q.projects+' projects · '+q.reviews+' reviews · '+q.openHelp+' open requests';
   $('beta-status').append(qa);
  }
 }catch(e){
  if(rev!==betaRevision||dash.hidden)return;
  $('beta-status').textContent='Metrics unavailable. Refresh to retry.';
  if(e.code===401||e.code===403)memberError(e);
 }
}
const invitations={
 Source:'Would you try finding a semiconductor supplier on SAGE and tell me what you need before contacting them?',
 Design:'Could you try drafting a technical portfolio entry on SAGE and tell me whether it captures your engineering contribution?',
 Teach:'Could you try drafting a chip design lesson on SAGE and tell me what the course editor is missing?',
 Supply:'Could you try describing a production capability on SAGE and tell me what information your buyers usually need?',
 Learn:'Could you try finding and saving a semiconductor exercise on SAGE and tell me what was confusing?',
 Careers:'Could you try looking for a remote semiconductor role on SAGE and share what would make it easier?',
 Hire:'Could you try drafting an engineering role on SAGE and tell me what would make it easier to recruit?',
 Explore:'Would you try finding someone with a specific chip design skill on SAGE and tell me how it went?'
};
let trialRevision=0;
async function loadTrials(){
 const rev=++trialRevision,box=$('trial-counts');
 box.textContent='Checking trials…';
 try{
  const data=await api('planMetrics');
  if(rev!==trialRevision||dash.hidden)return;
  const labels={eligible:'Reviewed companies',started:'Trials started',active:'Active',paused:'Awaiting review',cancelled:'Stopped within trial',expired:'Expired',interested:'Interested'};
  box.replaceChildren(...Object.entries(labels).map(([key,label])=>{
   if(!Number.isSafeInteger(data[key]))throw Error();
   const item=document.createElement('div'),value=document.createElement('strong');
   value.textContent=data[key];item.append(value,label);return item;
  }));
 }catch(e){if(rev===trialRevision&&!dash.hidden){box.textContent='Trial counts unavailable.';memberError(e);}}
}
$('trial-refresh').onclick=loadTrials;
$('trial-model').oninput=()=>{
 const n=$('trial-customers'),p=$('trial-price');
 $('trial-estimate').textContent=n.value&&p.value&&n.validity.valid&&p.validity.valid?
  'Projected per month · '+new Intl.NumberFormat('en',{style:'currency',currency:$('trial-currency').value}).format(n.valueAsNumber*p.valueAsNumber):'Enter a company count and monthly price.';
};
function clearTrials(){
 trialRevision++;$('trial-counts').replaceChildren();$('trial-model').open=false;
 $('trial-customers').value=$('trial-price').value=$('trial-estimate').textContent='';
 $('trial-currency').selectedIndex=0;
}
let study=null,studyRevision=0;
function prepareInvite(){
 const role=$('pilot-role').value;
 const ready=study?.accepting&&study.results.length<study.capacity;
 $('copy-pilot').disabled=!ready;
 $('pilot-message').value=ready?'Hi [Name],\n\n'+invitations[role]+' I’m inviting a small group to try one task and leave private feedback. You won’t need to publish anything or message anyone. A SAGE account is required. Participation is optional.\n\nYour study link → '+location.origin+'/app/?join=1&role='+role+'#study='+study.invite+'\nPlease keep this link private.\n\nPreview with sample data → '+location.origin+'/tour/\n\nOlaoluwa, SAGE':'';
 $('pilot-note').textContent=ready?'Personalize the greeting before sharing. Nothing is sent automatically.':'Drafts are available when study enrollment is open and has space.';
}
function studySummary(rows){
 const responses=rows.filter(r=>r.outcome),count=value=>responses.filter(r=>r.outcome===value).length;
 const total=responses.length,completed=count('Completed'),partial=count('Partial'),blocked=count('Blocked');
 const avg=total?(responses.reduce((a,r)=>a+r.ease,0)/total).toFixed(1):null;
 const text='SAGE founding member usability study · '+new Date().toISOString().slice(0,10)+' UTC\n'+
  rows.length+' enrolled · '+total+' responded · '+(rows.length-total)+' awaiting feedback.\n'+
  (total?completed+' completed the task, '+partial+' partially completed it and '+blocked+' were blocked. Average ease of use was '+avg+'/5.':'No responses yet.')+
  '\nEach participant chooses one task. Results are self-reported by volunteers with access to the study link. They do not measure active users or revenue.';
 return {total,completed,partial,blocked,avg,text};
}
function paintStudy(){
 const rows=study.results,summary=studySummary(rows);
 $('study-status').textContent=rows.length+' / '+study.capacity+' enrolled · '+(study.accepting?(rows.length>=study.capacity?'Full':'Open'):'Paused');
 $('study-toggle').textContent=study.accepting?'Pause enrollment':'Resume enrollment';
 $('study-copy').disabled=!summary.total;$('study-copy').textContent='Copy summary';
 $('study-summary').value=summary.text;
 const totals=$('study-totals');totals.replaceChildren();
 for(const [name,value] of [['Responded',summary.total],['Completed',summary.completed],['Partial',summary.partial],['Blocked',summary.blocked],['Ease / 5',summary.avg||'—']]){
  const tile=document.createElement('div'),n=document.createElement('strong');n.textContent=value;tile.append(n,name);totals.append(tile);
 }
 const list=$('study-notes');list.replaceChildren();
 const filter=$('study-filter').value;
 for(const row of rows){
  if(!row.outcome||filter&&filter!==row.outcome)continue;
  const card=document.createElement('article'),title=document.createElement('strong'),body=document.createElement('p');
  title.textContent=[row.track,row.device,row.outcome,row.ease+'/5'].join(' · ');
  body.textContent=row.note||'No comment added.';card.append(title,body);list.append(card);
 }
 if(!list.children.length)list.textContent='No feedback in this view.';
}
function clearStudy(){
 studyRevision++;study=null;
 $('study-notes').replaceChildren();$('study-totals').replaceChildren();$('study-summary').value='';
 $('study-status').textContent='';$('study-panel').hidden=true;prepareInvite();
}
async function loadStudy(op='overview'){
 const rev=++studyRevision;
 $('study-status').textContent='Checking enrollment…';
 try{
  const data=await api('study',{op});
  if(rev!==studyRevision||dash.hidden)return;
  const refresh=study&&study.invite===data.invite&&study.accepting===data.accepting&&study.results.length<data.capacity&&data.results.length<data.capacity;
  study=data;$('study-panel').hidden=false;paintStudy();if(!refresh)prepareInvite();
 }catch(e){
  if(rev!==studyRevision||dash.hidden)return;
  clearStudy();$('study-status').textContent='Study unavailable. Refresh to retry.';memberError(e);
 }
}
$('study-filter').onchange=()=>{if(study)paintStudy();};
$('study-toggle').onclick=()=>{if(study)loadStudy(study.accepting?'pause':'resume');};
$('study-rotate').onclick=()=>{if(study&&confirm('Replace the invitation link? Previously shared links will stop enrolling people. Current participants keep their access.'))loadStudy('rotate');};
$('study-refresh').onclick=()=>loadStudy();
$('study-copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('study-summary').value);$('study-copy').textContent='Summary copied';}
 catch{$('study-summary').select();}
};
$('pilot-role').onchange=prepareInvite;
$('copy-pilot').onclick=async()=>{
 try{await navigator.clipboard.writeText($('pilot-message').value);$('pilot-note').textContent='Draft copied. Nothing sent.';}
 catch{$('pilot-message').select();$('pilot-note').textContent='Copy the selected draft manually.';}
};
prepareInvite();
let memberOffset=0,memberQuery="",revision=0;
const memberNote=(text,error=false)=>{
 $("member-note").textContent=text;
 $("member-note").classList.toggle("error",error);
};
function resetMembers(){
 revision++;
 memberOffset=0;memberQuery="";
 $("member-list").textContent="";
 $("invite-form").reset();$("lookup-form").reset();memberNote("");
}
function memberError(error){
 if(error.code===401||error.code===403){
   setView(false);status.textContent="Session expired. Please sign in again.";
 }else memberNote(error.message,true);
}
async function refreshMembers(){
 const current=++revision;
 const list=$("member-list");
 $("previous-members").disabled=$("next-members").disabled=true;
 list.textContent="Loading members…";
 try{
   const response=await api("members",{operation:"list",address:memberQuery,offset:memberOffset});
   if(current!==revision||dash.hidden)return;
   list.textContent="";
   for(const member of response.members){
     const row=document.createElement("article"),contact=document.createElement("div");
     const date=document.createElement("small"),badge=document.createElement("span"),button=document.createElement("button");
     const revoked=!!member.revoked_at;
     const handle=member.email.endsWith("@members.fusein.invalid");
     contact.textContent=handle?"@"+member.email.split("@")[0]:member.email;
     if(member.granted_at){
       date.textContent=(revoked?"Revoked ":"Approved ")+new Date(member.revoked_at||member.granted_at).toLocaleDateString();
       contact.append(date);
     }
     badge.textContent=handle&&member.status==='Verified'?'Registered':member.status;
     if(revoked)badge.className="off";
     button.textContent=revoked?"Restore":"Revoke";
     button.className=revoked?"restore":"revoke";
     button.setAttribute("aria-label",button.textContent+" access for "+member.email);
     button.onclick=()=>{
       const prompt=revoked?"Restore member access for "+member.email+"? They must sign in again.":
         "Revoke access for "+member.email+"? This blocks further requests and retains their profile and posts.";
       if(confirm(prompt))changeAccess(revoked?"restore":"revoke",member.email,button);
     };
     row.append(contact,badge,button);list.append(row);
   }
   if(!response.members.length)list.textContent=memberQuery?"No matching members.":"No member invitations yet. Founder accounts are managed separately.";
   $("member-page").textContent="Page "+(memberOffset/20+1);
   $("previous-members").disabled=memberOffset===0;
   $("next-members").disabled=!response.more;
 }catch(error){
   if(current!==revision)return;
   list.textContent="";memberError(error);
 }
}
async function changeAccess(operation,address,button){
 if(button.disabled)return;
 button.disabled=true;
 try{
   await api("members",{operation,address});
   if(dash.hidden)return;
   if(operation==="invite"){
     $("invite-form").reset();$("lookup-form").reset();memberQuery="";memberOffset=0;
   }
   memberNote({invite:"Email approved for legacy access. No email was sent.",
    restore:"Access restored. The member must sign in again.",revoke:"Access revoked. Existing records are retained."}[operation]);
   await refreshMembers();
 }catch(error){memberError(error);}
 finally{button.disabled=false;}
}
$("invite-form").onsubmit=e=>{
 e.preventDefault();
 changeAccess("invite",e.target.elements.email.value.trim(),e.target.querySelector("button"));
};
$("lookup-form").onsubmit=e=>{
 e.preventDefault();memberOffset=0;memberQuery=e.target.elements.query.value.trim();memberNote("");refreshMembers();
};
$("clear-lookup").onclick=()=>{
 $("lookup-form").reset();memberQuery="";memberOffset=0;memberNote("");refreshMembers();
};
$("previous-members").onclick=()=>{memberOffset=Math.max(0,memberOffset-20);refreshMembers();};
$("next-members").onclick=()=>{memberOffset+=20;refreshMembers();};
$("copy-activation").onclick=async()=>{
 const url=new URL("/app/?join=1",location.origin).href;
 try{
   await navigator.clipboard.writeText(url);
   memberNote("Signup link copied. Anyone with the link can create a member account.");
 }catch{memberNote("Copy this activation link manually — "+url);}
};
window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});

function reportedItem(item){
 const box=document.createElement('details'),title=document.createElement('summary'),entry=item.entry;
 title.textContent=entry?entry.kind+' · '+entry.title:'Reported item removed';
 box.append(title);
 if(!entry)return box;
 const text=document.createElement('p');
 text.textContent=[entry.details,entry.snippet,entry.link].filter(Boolean).join(' · ');box.append(text);
 if(entry.illustration?.startsWith('data:image/jpeg;base64,')){
  const image=document.createElement('img');image.src=entry.illustration;image.width=200;image.loading='lazy';image.alt='Reported attachment';box.append(image);
 }
 const action=document.createElement('button'),note=document.createElement('p');
 action.type='button';
 function update(){
  action.textContent=entry.review_hold?'Restore to discovery':'Remove from discovery';
  note.textContent=entry.review_hold?'Held for review. Existing conversations remain accessible.':entry.closed?'Already closed by the author or assigned.':'Removal closes this item. It remains available in saved items and existing conversations.';
  action.hidden=entry.closed&&!entry.review_hold;
 }
 action.onclick=async()=>{
  if(!confirm(action.textContent+'?'))return;
  action.disabled=true;
  try{
   await api('reviewEntry',{ticket:item.id,hold:!entry.review_hold});
   entry.closed=entry.review_hold=!entry.review_hold;update();
  }catch(e){memberError(e);}
  finally{action.disabled=false;}
 };
 update();box.append(note,action);return box;
}
let ticketOffset=0;
async function tickets(){
 const list=$('ticket-list');
 try{
   const {items,more}=await api('tickets',{offset:ticketOffset});
   if(dash.hidden)return;
   list.textContent=items.length?'':'No requests in this view.';
   $('older-tickets').disabled=!more;
   $('newer-tickets').disabled=!ticketOffset;
   for(const item of items){
     const row=document.createElement('article'),head=document.createElement('strong'),body=document.createElement('p');
     head.textContent=[item.topic,item.case_member,new Date(item.created_at).toLocaleDateString()].join(' · ');
     body.textContent=item.message;
     const form=document.createElement('form'),statusInput=document.createElement('select'),answer=document.createElement('textarea'),submit=document.createElement('button');
     statusInput.setAttribute('aria-label','Request status');
     for(const s of ['Open','Reviewing','Resolved'])statusInput.add(new Option(s,s));
     statusInput.value=item.status;
     answer.setAttribute('aria-label','Reply to member');answer.maxLength=1000;answer.value=item.response||'';
     submit.textContent='Save response';
     form.append(answer,statusInput,submit);row.append(head,body);if(item.reported_entry)row.append(reportedItem(item));row.append(form);list.append(row);
     form.onsubmit=async event=>{
       event.preventDefault();submit.disabled=true;
       try{await api('resolve',{id:item.id,response:answer.value,status:statusInput.value});submit.textContent='Saved ✓';}
       catch(error){submit.textContent='Retry';memberError(error);}
       finally{submit.disabled=false;}
     };
   }
 }catch(error){list.textContent='Requests unavailable.';memberError(error);}
}
$('older-tickets').onclick=()=>{ticketOffset+=10;tickets();};
$('newer-tickets').onclick=()=>{ticketOffset=Math.max(0,ticketOffset-10);tickets();};
function estimate(){
 const currency=$('model-currency').value;
 const fields=['count','price','rate'].map(k=>$('model-'+k));
 const result=$('model-result');
 if(fields.some(f=>!f.validity.valid||!Number.isFinite(f.valueAsNumber))){
  result.textContent='Enter a whole project count, a price and a fee between 0 and 100%.';
  return;
 }
 const [count,price,rate]=fields.map(f=>f.valueAsNumber);
 const volume=count*price;
 const format=new Intl.NumberFormat('en',{style:'currency',currency,currencyDisplay:'code'}).format;
 result.textContent='Monthly project value · '+format(volume)+'  /  Estimated gross fees · '+format(volume*rate/100);
}
function resetEstimate(){
 for(const field of ['count','price','rate'])$('model-'+field).value='';
 $('model-currency').value='USD';
 $('model-result').textContent='Fill in all three numbers to see an estimate.';
}
$('model-clear').onclick=resetEstimate;
$('scenario').addEventListener('input',estimate);
$('cohort-generate')?.addEventListener('click',async event=>{
 const button=event.currentTarget,output=$('cohort-code');
 button.disabled=true;output.textContent='';
 try{
  const result=await api('issueCohortInvite');
  if(!dash.hidden)output.textContent=result.invitation;
 }catch(error){output.textContent=error.message;}
 finally{button.disabled=false;}
});
function setView(auth){
 if(!auth&&$('cohort-code'))$('cohort-code').textContent='';
if(!auth){$('network-totals').open=false;resetEstimate();$('scenario').open=false;}dash.hidden=!auth;signin.hidden=auth;if(!auth){clearBeta();clearTrials();clearStudy();$('ticket-list').textContent='';ticketOffset=0;resetMembers();$("totals").textContent="";records=[];$("rows").textContent="";$("stats").textContent="";}}function filtered(){let q=$("search").value.trim().toLowerCase();return records.filter(r=>!q||[r.name,r.email,r.company,r.focus,r.pillar,r.message].join(" ").toLowerCase().includes(q));}function cell(tr,t){const td=document.createElement("td");td.textContent=t??"";tr.append(td);return td;}function render(){const body=$("rows");body.textContent="";for(const r of filtered()){let tr=document.createElement("tr");cell(tr,new Date(r.created_at).toLocaleString());cell(tr,r.name+" / "+r.email+(r.company?" / "+r.company:""));cell(tr,labels[r.role]||r.role);cell(tr,r.focus+" / "+r.pillar);cell(tr,r.message);let td=cell(tr,""),sel=document.createElement("select");sel.setAttribute("aria-label","Status for "+r.name);for(const s of statuses){const o=document.createElement("option");o.value=s;o.textContent=s;sel.append(o);}sel.value=r.status;td.append(sel);sel.addEventListener("change",async()=>{sel.disabled=true;try{await api("update",{id:r.id,status:sel.value});await load();}catch(e){status.textContent=e.message;sel.value=r.status;}finally{sel.disabled=false;}});let act=cell(tr,""),del=document.createElement("button");del.textContent="Delete";del.addEventListener("click",async()=>{if(!confirm("Permanently delete this inquiry?"))return;del.disabled=true;try{await api("delete",{id:r.id});await load();}catch(e){status.textContent=e.message;del.disabled=false;}});act.append(del);body.append(tr);}if(!body.children.length){const tr=document.createElement("tr"),td=cell(tr,"No matching inquiries.");td.colSpan=7;body.append(tr);}$("page").textContent="Page "+(Math.floor(offset/100)+1);$("prev").disabled=offset===0;$("next").disabled=!more;const stats=$("stats");stats.textContent="";for(const [key,label] of Object.entries(labels)){const a=document.createElement("article"),n=document.createElement("strong");n.textContent=String(records.filter(r=>r.role===key).length);a.append(n,document.createTextNode(label+" · current page"));stats.append(a);}}async function load(){try{const d=await api("list",{offset,role:$("filter").value,status:$("status-filter").value});$("totals").textContent="";
api("counts",{}).then(counts=>{
 if(dash.hidden)return;

 $("totals").textContent="";
 $("totals").append(...Object.entries(counts).map(([label,value])=>{
 const tile=document.createElement("article"),number=document.createElement("strong");
 number.textContent=value;tile.append(number," "+label);return tile;
 }));
}).catch(()=>{$("totals").textContent="Totals unavailable. Refresh to retry.";});
if($('ed-office'))$('ed-office').hidden=false;if($('cohort-tools'))$('cohort-tools').hidden=!d.cohort;records=d.records;more=d.more;setView(true);loadBeta();loadTrials();loadStudy();refreshMembers();tickets();render();status.textContent="Authenticated founder session. Keep this information private.";}catch(e){if(e.code===401||e.code===403)setView(false);status.textContent=e.message;}}$("login").addEventListener("submit",async e=>{e.preventDefault();const button=e.target.querySelector("button[type=submit]");button.disabled=true;try{const result=await api("login",Object.fromEntries(new FormData(e.target)));e.target.reset();if(result.mfaRequired)return location.replace("/app/?verify=founder");await load();}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});$("logout").addEventListener("click",async()=>{try{await api("logout",{});setView(false);status.textContent="Signed out.";}catch(e){status.textContent=e.message;}});$("refresh").addEventListener("click",load);["filter","status-filter"].forEach(id=>$(id).addEventListener("change",()=>{offset=0;load();}));$("search").addEventListener("input",render);$("prev").addEventListener("click",()=>{offset=Math.max(0,offset-100);load();});$("next").addEventListener("click",()=>{if(more){offset+=100;load();}});$("export").addEventListener("click",()=>{const columns=["created_at","name","email","role","focus","company","pillar","message","status"];const safe=v=>{let s=String(v??"");if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const csv=[columns.join(","),...filtered().map(r=>columns.map(k=>safe(r[k])).join(","))].join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="sage-inquiries.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});api("state",{}).then(d=>{if(d.authenticated)load();else{setView(false);status.textContent="Sign in with the authorized founder account.";}}).catch(e=>{signin.hidden=true;dash.hidden=true;status.textContent=e.message;});})();