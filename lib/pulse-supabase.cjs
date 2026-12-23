const {jobs,mix,identity,editionSize,backlogSize,extract}=require('./pulse.cjs');
const {collectFosdem,tracks}=require('./fosdem.cjs');
const {shortJobs}=require('./pulse-shorts.cjs');
const {read}=require('./wire.cjs');

const day=86_400_000;
const extraNews=[
 ['Tom’s Hardware','https://www.tomshardware.com/feeds.xml','News'],
 ['CNX Software','https://www.cnx-software.com/feed/','News'],
 ['Phoronix','https://www.phoronix.com/rss.php','News'],
 ['Ars Technica','https://arstechnica.com/feed/','News'],
].map(feed=>({name:feed[0],run:now=>read(feed,(xml,source)=>extract(xml,source,now))}));
const sources=[...jobs,...shortJobs,...extraNews,...tracks.map(name=>({name:'FOSDEM '+name,run:now=>collectFosdem(name,now)}))];

function eligible(item,now){
 const age=now-Date.parse(item.date);
 const days=item.kind==='News'?45:item.topic==='FOSDEM'?730:item.short===true&&item.source==='Fireship'?1100:120;
 return age>=0&&age<day*days;
}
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
 const rows=Object.values(batches).flatMap(batch=>batch.items).filter(item=>eligible(item,now));
 if(!rows.length)throw Error('No current Pulse items');
 const latest=previous.edition?.watermark||'';
 const ranked=mix(rows,rows.filter(row=>row.date<=latest),editionSize+backlogSize);
 const items=ranked.slice(0,editionSize);
 const visible=new Set(items.flatMap(row=>[row.url,identity(row.title)]));
 const reserve=[...ranked.slice(editionSize),...(previous.edition?.items||[]),...(previous.edition?.more||[])].filter(row=>
  eligible(row,now)&&!visible.has(row.url)&&!visible.has(identity(row.title)));
 const more=mix(reserve,[],backlogSize);
 const watermark=rows.reduce((date,row)=>row.date>date?row.date:date,latest);
 const old=new Set((previous.edition?.items||[]).flatMap(row=>[row.url,identity(row.title)]));
 const added=items.filter(row=>row.date>latest&&!old.has(row.url)&&!old.has(identity(row.title))).length;
 return {batches,edition:{checked,items,more,unavailable,watermark,added,mode:'supabase'}};
}
module.exports={collect};
