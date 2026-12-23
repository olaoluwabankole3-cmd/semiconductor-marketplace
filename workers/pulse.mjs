import pulse from '../lib/pulse.cjs';
const {jobs,mix,identity}=pulse;
const day=86400000;
const keys=jobs.map(job=>'source:'+job.name);
const edition='edition-v1';
// One feed per invocation keeps large XML feeds independent on the Free plan.
// Publish only after the last source has had time to propagate through KV.
export async function refresh(store,slot,now){
 const checked=new Date(now).toISOString();
 if(slot<jobs.length){
  const rows=await jobs[slot].run();
  await store.put(keys[slot],JSON.stringify({checked,items:rows.slice(0,rows[0]?.kind==='Video'?14:40)}),{expirationTtl:3*day/1000});
  return;
 }
 if(slot!==35)return;
 const data=await store.get([...keys,edition],{type:'json'});
 const last=data.get(edition);
 const prior=last?.items||[];
 const unavailable=[],rows=[];
 for(const [i,key] of keys.entries()){
  const batch=data.get(key);
  if(!batch||now-Date.parse(batch.checked)>3600000)unavailable.push(jobs[i].name);
  if(batch)rows.push(...batch.items);
 }
 if(!rows.length||unavailable.length===jobs.length)throw Error('No refresh. Retaining the last successful edition.');
 // The release window advances only on genuinely newer publications.
 const latest=last?.watermark||'';
 const earlier=rows.filter(x=>x.date<=latest);
 const items=mix(rows,earlier);
 const watermark=rows.reduce((date,row)=>date>row.date?date:row.date,latest);
 const old=new Set(prior.flatMap(x=>[x.url,identity(x.title)]));
 const added=items.filter(x=>x.date>latest&&!old.has(x.url)&&!old.has(identity(x.title))).length;
 await store.put(edition,JSON.stringify({checked,items,unavailable,watermark,added}),{expirationTtl:3*day/1000});
}
export default {
 async scheduled(event,env){
  await refresh(env.PULSE,new Date(event.scheduledTime).getUTCMinutes(),event.scheduledTime);
 },
 async fetch(request,env){
  if(request.method!=='GET'||new URL(request.url).pathname!=='/edition.json')return new Response(null,{status:404});
  const body=await env.PULSE.get(edition,{cacheTtl:300});
  if(!body)return new Response(null,{status:503});
  return new Response(body,{headers:{'Content-Type':'application/json','Cache-Control':'public, max-age=300','X-Content-Type-Options':'nosniff','X-Robots-Tag':'noindex'}});
 }
};
