'use strict';
const planUI=(()=>{
 const keys=['engineers','reviewers','projects','revisions','pending','changes','approved'];
 const labels=['Engineers','Reviewers','Projects','Revisions','Awaiting review','Changes requested','Approved'];
 const units=['Design','Research','Systems','Verification'];
 function summarize(rows){
  if(!Array.isArray(rows)||rows.length!==units.length||!units.every(unit=>rows.some(r=>r.unit===unit))||
    rows.some(r=>keys.some(k=>!Number.isSafeInteger(r[k])||r[k]<0)))throw Error('Refresh the report to try again.');
  const totals=Object.fromEntries(keys.map(k=>[k,rows.reduce((sum,r)=>sum+r[k],0)]));
  const csv=[['Department',...labels],...rows.map(r=>[r.unit,...keys.map(k=>r[k])])].map(line=>line.join(',')).join('\r\n');
  return {totals,csv};
 }
 const date=value=>esc(new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}));
 const button=(op,label,primary=false)=>btn('planAction',label,op,primary?'primary':'');
 function plans(p){
  const ends=p.expires?date(p.expires):'';
  const options={
   free:p.reviewed?button('start','Start free 30-day trial',true):'<p>Managers can start a trial once SAGE has reviewed their company page.</p>',
   trial:'<p>Trial active until '+ends+'.</p>'+button('report','View review report',true)+button('cancel','End trial'),
   paused:'<p>Access paused while your company page awaits review. The trial still ends '+ends+'.</p>'+button('cancel','End trial'),
   cancelled:'<p>Trial stopped. The original trial window ends '+ends+'.</p>'+(p.reviewed?button('resume','Resume trial',true):''),
   expired:'<p>Trial ended '+ends+'. Your team retains all free features.</p>'
  };
  openEditor('<section class="team-plan"><small>SAGE / Plans &amp; access</small><h2>'+esc(p.company||'Membership')+'</h2>'+
   '<h3>Free</h3><p>Profiles, posts, messages, team projects and design reviews stay free.</p>'+
   '<div class="plan-offer"><small>Company managers</small><h3>SAGE Teams</h3><p>See which departments have designs waiting for review. Download project, staffing and revision counts as a CSV.</p>'+
   '<p><strong>$0 for 30 days</strong> · One trial per company. No card, charges or automatic renewal.</p>'+options[p.status]+'</div>'+
   (p.reviewed||p.interested?'<p>Would your company consider paid access after the trial? We count responses privately. This is optional and makes no purchase.</p>'+
   (p.interested?'<strong>Interest recorded</strong> '+button('withdraw','Withdraw interest'):button('interest','Mark as interested')):'')+'</section>');
 }
 function report(p,download){
  const {totals:t,csv}=summarize(p.report);
  if(download){
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
   a.download='sage-team-review-'+p.asof.slice(0,10)+'.csv';a.click();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   return;
  }
  const queue=p.report.filter(r=>r.pending).sort((a,b)=>b.pending-a.pending);
  const insight=!t.projects?'Create a department project in Engineering teams to see it here.':
   queue.length?'Waiting for a first review · '+queue.map(r=>r.unit+' ('+r.pending+')').join(', '):'Every current revision has received a review.';
  openEditor('<section class="team-plan"><small>'+esc(p.company)+'</small><h2>Design reviews</h2><p>Snapshot at '+date(p.asof)+'. Review status covers the latest revision of each department project.</p>'+
   '<div class="plan-offer"><strong>'+t.projects+' projects · '+t.revisions+' revisions</strong><p>'+insight+'</p>'+button('download','Download CSV',true)+btn('plans','Plans & access')+'</div>'+
   p.report.map(r=>'<h3>'+r.unit+'</h3><p>'+r.engineers+' engineers · '+r.reviewers+' reviewers · '+r.projects+' projects</p><dl>'+
   keys.slice(4).map((k,i)=>'<div><dt>'+labels[i+4]+'</dt><dd>'+r[k]+'</dd></div>').join('')+'</dl>').join('')+'</section>');
 }
 async function handle(action,id){
  const op=action==='plans'?'state':id;
  if(op==='cancel'&&!confirm('End report access now? You can resume until the original expiry date.'))return;
  const p=await api('plan',{op:op==='download'?'report':op,confirm:op==='start'});
  if(op==='report'||op==='download')return report(p,op==='download');
  plans(p);
 }
 return {handle,summarize};
})();
if(typeof module!=='undefined')module.exports=planUI;
