const c=require("../lib/intake-server.cjs");module.exports=async(req,res)=>{if(req.method!=="POST")return c.send(res,405,{message:"Method not allowed."});if(!c.sameOrigin(req))return c.send(res,403,{message:"Request origin denied."});const cfg=c.config();if(!cfg)return c.send(res,503,{message:"Founder workspace is not configured yet."});let b;try{b=c.body(req);}catch{return c.send(res,400,{message:"Invalid request."});}try{if(b.action==="logout"){const t=c.token(req);if(t)await c.request(cfg,"/auth/v1/logout?scope=local",{method:"POST",auth:true,token:t}).catch(()=>{});c.cookie(res,"",0);return c.send(res,200,{ok:true});}if(b.action==="login"){let email,password;try{email=c.field(b.email,254,3);password=b.password;if(typeof password!=="string"||!password||password.length>256)throw Error();}catch{return c.send(res,400,{message:"Invalid credentials."});}if(!await c.rate(req,cfg,"login",8)||!await c.identityRate(cfg,email,"founder-login"))return c.send(res,429,{message:"Too many attempts. Try again later."});const r=await c.request(cfg,"/auth/v1/token?grant_type=password",{method:"POST",auth:true,data:{email,password}});
if(r.ok&&r.data?.user?.email_confirmed_at){
 const mfa=require('../lib/mfa.cjs');
 const step=mfa.begin(cfg,r.data,'founder');
 if(step){
  c.cookie(res,'',0);mfa.append(res,step);
  return c.send(res,200,{mfaRequired:true});
 }
}
if(!r.ok||!r.data?.user?.email_confirmed_at||!await c.access(cfg,r.data.access_token,true)||!/^[A-Za-z0-9_.-]{20,4096}$/.test(r.data?.access_token||""))return c.send(res,401,{message:"Sign-in unsuccessful."});c.cookie(res,r.data.access_token,Math.min(900,Number(r.data.expires_in)||900));return c.send(res,200,{ok:true});}const authenticated=await c.founder(req,cfg);if(b.action==="state")return authenticated?c.send(res,200,{authenticated:true,...(process.env.SAGE_COHORT==='true'?{cohort:true}:{})}):c.send(res,200,{authenticated:false});if(!authenticated)return c.send(res,401,{message:"Founder sign-in required."});
if(b.action==='editorial')return await require('../lib/editorial.cjs').handle(req,res,cfg,b,true);
if(b.action==='issueCohortInvite'&&process.env.SAGE_COHORT==='true'){
 const crypto=require('node:crypto');
 const invitation=crypto.randomBytes(16).toString('hex');
 const proof=crypto.createHash('sha256').update(invitation).digest('hex');
 const issued=await c.request(cfg,'/rest/v1/rpc/sage_issue_invite',{method:'POST',data:{proof}});
 if(!issued.ok||issued.data!==true)return c.send(res,503,{message:'Invitation unavailable.'});
 return c.send(res,200,{invitation});
}
if(b.action==='betaMetrics'){
 const result=await c.request(cfg,'/rest/v1/rpc/sage_beta_metrics',{method:'POST',data:{}});
 if(!result.ok||!result.data)throw Error('Metrics unavailable');
 return c.send(res,200,result.data);
}
if(b.action==='planMetrics'){
 const result=await c.request(cfg,'/rest/v1/rpc/sage_team_plan',{method:'POST',data:{op:'metrics'}});
 if(!result.ok||!result.data)throw Error('Trial counts unavailable');
 return c.send(res,200,result.data);
}
if(b.action==="members"){
 const {operation,address="",offset=0}=b;
 if(!["invite","list","revoke","restore"].includes(operation)||
    !Number.isSafeInteger(offset)||offset<0||offset>100000||
    typeof address!=="string"||address.length>254||
    (operation!=="list"&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.trim()))){
   return c.send(res,400,{message:"Check the email address or page."});
 }
 if(operation==="invite"&&address.trim().toLowerCase().endsWith("@members.fusein.invalid"))return c.send(res,400,{message:"Use a real email address for legacy invitations."});
 const result=await c.request(cfg,"/rest/v1/rpc/manage_members",{
   method:"POST",data:{operation,address:address.trim().toLowerCase(),skip_rows:offset}
 });
 if(!result.ok||!result.data)throw Error("Member access unavailable");
 if(operation==="list"){
   if(!Array.isArray(result.data))throw Error("Invalid result");
   return c.send(res,200,{members:result.data.slice(0,20),more:result.data.length>20});
 }
 if(result.data.changed!==true)return c.send(res,409,{message:operation==="invite"?
   "That address already has a record. Search for it to review access.":
   "Access was unchanged. Refresh the list and check the current status."});
 return c.send(res,200,{ok:true});
}
if(b.action==="study"){
 if(!['overview','pause','resume','rotate'].includes(b.op))return c.send(res,400,{message:"Choose a study action."});
 const r=await c.request(cfg,'/rest/v1/rpc/sage_study',{method:'POST',data:{op:b.op,payload:{}}});
 if(!r.ok||!r.data||!Array.isArray(r.data.results))throw Error();
 return c.send(res,200,r.data);
}
if(b.action==="reviewEntry"){
 if(!c.uuid.test(b.ticket)||typeof b.hold!=="boolean")return c.send(res,400,{message:"Choose a reported item and decision."});
 const result=await c.request(cfg,"/rest/v1/rpc/sage_review_entry",{method:"POST",data:{ticket:b.ticket,hold:b.hold}});
 if(!result.ok)throw Error();
 return result.data===true?c.send(res,200,{ok:true}):c.send(res,409,{message:"Item unavailable or already changed. Refresh the queue."});
}
if(b.action==="tickets"){
 const n=b.offset||0;
 if(!Number.isSafeInteger(n)||n<0||n>100000)return c.send(res,400,{message:"Invalid page."});
 const result=await c.request(cfg,"/rest/v1/member_requests?select=*,case_member&order=created_at.desc&limit=11&offset="+n);
 if(!result.ok||!Array.isArray(result.data))throw Error();
 const items=result.data.slice(0,10);
 const ids=[...new Set(items.map(row=>row.reported_entry).filter(id=>c.uuid.test(id)))];
 if(ids.length){
   const entries=await c.request(cfg,"/rest/v1/entries?select=id,kind,title,details,link,illustration,snippet,closed,review_hold&id=in.("+ids.join(",")+")");
   if(!entries.ok||!Array.isArray(entries.data))throw Error();
   for(const row of items)if(row.reported_entry)row.entry=entries.data.find(entry=>entry.id===row.reported_entry)||null;
 }
 return c.send(res,200,{items,more:result.data.length>10});
}
if(b.action==="resolve"){
 if(!c.uuid.test(b.id)||!["Open","Reviewing","Resolved"].includes(b.status))return c.send(res,400,{message:"Check the request."});
 const result=await c.request(cfg,"/rest/v1/member_requests?id=eq."+b.id,{method:"PATCH",data:{status:b.status,response:c.field(b.response,1000)},prefer:"return=representation"});
 if(!result.ok||!result.data?.length)throw Error();
 return c.send(res,200,{ok:true});
}
if(b.action==="counts"){
 const totals=await c.request(cfg,"/rest/v1/rpc/sage_founder_overview",{method:"POST",data:{}});
 if(!totals.ok||!totals.data)throw Error("Counts unavailable");
 return c.send(res,200,totals.data);
}
if(b.action==="list"){const offset=Number(b.offset||0);if(!Number.isInteger(offset)||offset<0||offset>1000000||b.role&&!c.roles.includes(b.role)||b.status&&!c.statuses.includes(b.status))return c.send(res,400,{message:"Invalid filters."});const q=new URLSearchParams({select:"id,created_at,name,email,role,focus,company,pillar,message,status",order:"created_at.desc,id.desc",offset:String(offset),limit:"101"});if(b.role)q.set("role","eq."+b.role);if(b.status)q.set("status","eq."+b.status);const r=await c.request(cfg,"/rest/v1/fusein_inquiries?"+q);if(!r.ok||!Array.isArray(r.data))throw Error("List failed");return c.send(res,200,{...(process.env.SAGE_COHORT==='true'?{cohort:true}:{}),records:r.data.slice(0,100),more:r.data.length>100});}if(!c.uuid.test(b.id||""))return c.send(res,400,{message:"Invalid inquiry ID."});if(b.action==="update"){if(!c.statuses.includes(b.status))return c.send(res,400,{message:"Invalid status."});const r=await c.request(cfg,"/rest/v1/fusein_inquiries?id=eq."+b.id,{method:"PATCH",data:{status:b.status},prefer:"return=representation"});if(!r.ok||!r.data?.length)throw Error("Update failed");return c.send(res,200,{ok:true});}if(b.action==="delete"){const r=await c.request(cfg,"/rest/v1/fusein_inquiries?id=eq."+b.id,{method:"DELETE",prefer:"return=representation"});if(!r.ok||!r.data?.length)throw Error("Delete failed");return c.send(res,200,{ok:true});}return c.send(res,400,{message:"Unknown action."});}catch(e){return c.send(res,503,{message:"Founder service unavailable. Try again later."});}};