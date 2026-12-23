const {jobs,mix,identity,editionSize,backlogSize}=require('./pulse.cjs');
const {collectFosdem,tracks}=require('./fosdem.cjs');

const day=86_400_000;
const sources=[...jobs,...tracks.map(name=>({name:'FOSDEM '+name,run:now=>collectFosdem(name,now)}))];

async function collect(previous={},now=Date.now(),collectors=sources){
 const checked=new Date(now).toISOString();
 const batches={},unavailable=[];
 for(let offset=0;offset<collectors.length;offset+=5){
  const group=collectors.slice(offset,offset+5);
  const results=await Promise.allSettled(group.map(job=>job.run(now)));
  for(const [i,job] of group.entries()){
   const result=results[i];
   if(result.status==='fulfilled'){
    batches[job.name]={checked,items:result.value.slice(0,40)};
   }else{
    unavailable.push(job.name);
    const prior=previous.batches?.[job.name];
    if(prior&&now-Date.parse(prior.checked)<3*day)batches[job.name]=prior;
   }
  }
 }
 if(unavailable.length===collectors.length)throw Error('All Pulse sources failed');
 const rows=Object.values(batches).flatMap(batch=>batch.items).filter(item=>{
  const age=now-Date.parse(item.date);
  return age>=0&&age<day*(item.kind==='News'?45:item.topic==='FOSDEM'?730:120);
 });
 if(!rows.length)throw Error('No current Pulse items');
 const latest=previous.edition?.watermark||'';
 const ranked=mix(rows,rows.filter(row=>row.date<=latest),editionSize+backlogSize);
 const items=ranked.slice(0,editionSize);
 const visible=new Set(items.flatMap(row=>[row.url,identity(row.title)]));
 const reserve=[...ranked.slice(editionSize),...(previous.edition?.items||[]),...(previous.edition?.more||[])].filter(row=>{
  const age=now-Date.parse(row.date);
  return age>=0&&age<day*(row.kind==='News'?45:row.topic==='FOSDEM'?730:120)&&
   !visible.has(row.url)&&!visible.has(identity(row.title));
 });
 const more=mix(reserve,[],backlogSize);
 const watermark=rows.reduce((date,row)=>row.date>date?row.date:date,latest);
 const old=new Set((previous.edition?.items||[]).flatMap(row=>[row.url,identity(row.title)]));
 const added=items.filter(row=>row.date>latest&&!old.has(row.url)&&!old.has(identity(row.title))).length;
 return {batches,edition:{checked,items,more,unavailable,watermark,added,mode:'supabase'}};
}
module.exports={collect};
