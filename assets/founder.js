"use strict";(()=>{const $=id=>document.getElementById(id);let records=[],offset=0,more=false;const status=$("admin-status"),dash=$("dashboard"),signin=$("signin");const labels={"early_user":"Early user","founding_collaborator":"Founding collaborator","investor":"Investor","industry_partner":"Industry partner"};const statuses=["new","reviewing","contacted","closed"];async function api(action,data){const r=await fetch("/api/founder",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,...data}),cache:"no-store"});const d=await r.json();if(!r.ok){const e=Error(d.message||"Request failed");e.code=r.status;throw e;}return d;}
let memberOffset=0,memberQuery="",revision=0;
const memberNote=(text,error=false)=>{
 $("member-note").textContent=text;
 $("member-note").classList.toggle("error",error);
};
function resetMembers(){
 revision++;
 memberOffset=0;memberQuery="";
 $("member-list").replaceChildren();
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
   list.replaceChildren();
   for(const member of response.members){
     const row=document.createElement("article"),contact=document.createElement("div");
     const date=document.createElement("small"),badge=document.createElement("span"),button=document.createElement("button");
     const revoked=!!member.revoked_at;
     contact.textContent=member.email;
     if(member.granted_at){
       date.textContent=(revoked?"Revoked ":"Approved ")+new Date(member.revoked_at||member.granted_at).toLocaleDateString();
       contact.append(date);
     }
     badge.textContent=member.status;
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
   list.replaceChildren();memberError(error);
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
   memberNote({invite:"Address approved. Copy the activation link to share privately. No email was sent.",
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
 const url=new URL("/app/?activate=1",location.origin).href;
 try{
   await navigator.clipboard.writeText(url);
   memberNote("Activation link copied. Only approved addresses can activate.");
 }catch{memberNote("Copy this activation link manually — "+url);}
};
window.addEventListener("pageshow",event=>{if(event.persisted)location.reload();});

function setView(auth){dash.hidden=!auth;signin.hidden=auth;if(!auth){resetMembers();$("totals").replaceChildren();records=[];$("rows").replaceChildren();$("stats").replaceChildren();}}function filtered(){let q=$("search").value.trim().toLowerCase();return records.filter(r=>!q||[r.name,r.email,r.company,r.focus,r.pillar,r.message].join(" ").toLowerCase().includes(q));}function cell(tr,t){const td=document.createElement("td");td.textContent=t??"";tr.append(td);return td;}function render(){const body=$("rows");body.replaceChildren();for(const r of filtered()){let tr=document.createElement("tr");cell(tr,new Date(r.created_at).toLocaleString());cell(tr,r.name+" / "+r.email+(r.company?" / "+r.company:""));cell(tr,labels[r.role]||r.role);cell(tr,r.focus+" / "+r.pillar);cell(tr,r.message);let td=cell(tr,""),sel=document.createElement("select");sel.setAttribute("aria-label","Status for "+r.name);for(const s of statuses){const o=document.createElement("option");o.value=s;o.textContent=s;sel.append(o);}sel.value=r.status;td.append(sel);sel.addEventListener("change",async()=>{sel.disabled=true;try{await api("update",{id:r.id,status:sel.value});await load();}catch(e){status.textContent=e.message;sel.value=r.status;}finally{sel.disabled=false;}});let act=cell(tr,""),del=document.createElement("button");del.textContent="Delete";del.addEventListener("click",async()=>{if(!confirm("Permanently delete this inquiry?"))return;del.disabled=true;try{await api("delete",{id:r.id});await load();}catch(e){status.textContent=e.message;del.disabled=false;}});act.append(del);body.append(tr);}if(!body.children.length){const tr=document.createElement("tr"),td=cell(tr,"No matching inquiries.");td.colSpan=7;body.append(tr);}$("page").textContent="Page "+(Math.floor(offset/100)+1);$("prev").disabled=offset===0;$("next").disabled=!more;const stats=$("stats");stats.replaceChildren();for(const [key,label] of Object.entries(labels)){const a=document.createElement("article"),n=document.createElement("strong");n.textContent=String(records.filter(r=>r.role===key).length);a.append(n,document.createTextNode(label+" · current page"));stats.append(a);}}async function load(){try{const d=await api("list",{offset,role:$("filter").value,status:$("status-filter").value});$("totals").replaceChildren();
api("counts",{}).then(counts=>{
 if(dash.hidden)return;
 $("totals").replaceChildren(...Object.entries(counts).map(([label,value])=>{
 const tile=document.createElement("article"),number=document.createElement("strong");
 number.textContent=value;tile.append(number," "+label);return tile;
 }));
}).catch(()=>{$("totals").textContent="Totals unavailable. Refresh to retry.";});
records=d.records;more=d.more;setView(true);refreshMembers();render();status.textContent="Authenticated founder session. Keep this information private.";}catch(e){if(e.code===401||e.code===403)setView(false);status.textContent=e.message;}}$("login").addEventListener("submit",async e=>{e.preventDefault();const button=e.target.querySelector("button");button.disabled=true;try{await api("login",Object.fromEntries(new FormData(e.target)));e.target.reset();await load();}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});$("logout").addEventListener("click",async()=>{try{await api("logout",{});setView(false);status.textContent="Signed out.";}catch(e){status.textContent=e.message;}});$("refresh").addEventListener("click",load);["filter","status-filter"].forEach(id=>$(id).addEventListener("change",()=>{offset=0;load();}));$("search").addEventListener("input",render);$("prev").addEventListener("click",()=>{offset=Math.max(0,offset-100);load();});$("next").addEventListener("click",()=>{if(more){offset+=100;load();}});$("export").addEventListener("click",()=>{const columns=["created_at","name","email","role","focus","company","pillar","message","status"];const safe=v=>{let s=String(v??"");if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};const csv=[columns.join(","),...filtered().map(r=>columns.map(k=>safe(r[k])).join(","))].join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="fusein-inquiries.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});api("state",{}).then(d=>{if(d.authenticated)load();else{setView(false);status.textContent="Sign in with the authorized founder account.";}}).catch(e=>{signin.hidden=true;dash.hidden=true;status.textContent=e.message;});})();