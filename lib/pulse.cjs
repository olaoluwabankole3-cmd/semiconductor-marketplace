const {tech,channels,collect}=require('./video-sources.cjs');
const {feeds,clean,read,parse}=require('./wire.cjs');
const sources=[
 ...feeds.slice(0,3).map(pair=>[...pair,'News']),
 ['Semiconductor Digest','https://www.semiconductor-digest.com/feed/','News'],
 ['MIT News','https://news.mit.edu/rss/topic/semiconductors','Research'],
 ['arXiv','https://rss.arxiv.org/rss/cs.AR','Research'],
 ['ASML','https://www.youtube.com/feeds/videos.xml?user=ASMLcompany','Video'],
 ['Intel','https://www.youtube.com/feeds/videos.xml?user=channelintel','Video'],
 ...Object.entries({
  'Texas Instruments':'TexasInstruments','Analog Devices':'AnalogDevicesInc',
  'Micron Technology':'MicronTechnology','Microchip Technology':'MicrochipTechnology',
  NVIDIA:'NVIDIA',AMD:'AMD',Arm:'armflix',GlobalFoundries:'GlobalFoundries',EEVblog:'EEVblog'
 }).map(([name,user])=>[name,'https://www.youtube.com/feeds/videos.xml?user='+user,'Video'])
];
const relevant=/\b(?:microchips?|chip(?:s|lets?)?|semiconductors?|fabs?|foundr(?:y|ies)|wafers?|silicon|photonics?|transistors?|lithograph\w*|RISC-V|FPGAs?|ASICs?|SoCs?|HBM\w*|DRAM|NAND|EUV|accelerators?|TSMC|integrated circuits?|processors?|CPUs?|GPUs?|CMOS|GaN|Mott-RAM|memory|EDA|MOSFETs?|microcontrollers?)\b/i;
const engineering=/\b(?:LTspice|op amps?|diodes?|PCIe|LPDDR\w*|buck converter|cleanroom|megafab|dsPIC|advanced packaging|CAN FD|serial flash)\b/i;
function extract(xml,feed,now=Date.now()){
 const [source,,kind]=feed;
 if(kind!=='Video'&&source!=='arXiv')
  return parse(xml,feed,now).filter(x=>relevant.test(x.title)||tech.test(x.title)).map(x=>({...x,kind}));
 const items=[];
 const day=xml.match(/<pubDate>(.*?)<\/pubDate>/)?.[1];
 for(const block of xml.split(kind==='Video'?'<entry>':'<item>').slice(1,41)){
  const tag=name=>clean(block.split('<'+name+'>')[1]?.split('</'+name+'>')[0]||'');
  const title=tag('title'),time=Date.parse(kind==='Video'?tag('published'):tag('pubDate')||day);
  const video=kind==='Video';
  if(video&&/ceremony|holiday|event highlights|live replay|robotics wall|earnings|webinar registration/i.test(title))continue;
  if(!(relevant.test(title)||(video&&(engineering.test(title)||tech.test(title))))||title.length>260||!Number.isFinite(time)||time>now||now-time>120*86400000)continue;
  const id=tag('yt:videoId');
  const url=kind==='Video'?'https://www.youtube.com/watch?v='+id:tag('link');
  if(kind==='Video'?!/^[\w-]{11}$/.test(id):!/^https:\/\/arxiv\.org\/abs\/\d{4}\.\d{4,5}(v\d+)?$/.test(url))continue;
  items.push({title,source,kind,url,date:new Date(time).toISOString(),topic:kind==='Video'?'YouTube':'Preprint'});
 }
 return items;
}
function identity(title){
 return title.toLowerCase().replace(/\s*\|\s*\w+ \d+,? \d{4}$/,'').replace(/[^\p{Letter}\p{Number}]/gu,'');
}
const editionSize=60,backlogSize=150;
function mix(rows,previous=[],limit=editionSize){
 const seen=new Set(),groups={News:[],Video:[],Research:[]};
 const shortsByUrl=new Map(rows.filter(row=>row.short===true).map(row=>[row.url,row]));
 for(const candidate of [...rows].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))){
  const row=shortsByUrl.get(candidate.url)||candidate;
  const key=identity(row.title);
  if(!key||seen.has(key)||seen.has(row.url))continue;
  seen.add(row.url);seen.add(key);
  groups[row.kind].push(row);
 }
 // Give every channel a turn before repeating a publisher.
 const counts=new Map();
 groups.Video=groups.Video.map(row=>{
  const round=counts.get(row.source)||0;
  counts.set(row.source,round+1);
  return {round,row};
 }).sort((a,b)=>a.round-b.round).map(x=>x.row);
 const old=new Set(previous.flatMap(x=>[x.url,identity(x.title)]));
 const rank=x=>Number(old.has(x.url)||old.has(identity(x.title)));
 const shorts=groups.Video.filter(row=>row.short===true).sort((a,b)=>rank(a)-rank(b));
 const youtube=groups.Video.filter(row=>row.topic==='YouTube'&&row.short!==true);
 const platforms=new Map();
 for(const row of groups.Video){
  if(row.topic==='YouTube'||row.short===true)continue;
  if(!platforms.has(row.topic))platforms.set(row.topic,[]);
  platforms.get(row.topic).push(row);
 }
 const rotation=youtube.splice(0,1);
 for(const queue of platforms.values())rotation.push(queue.shift());
 while(youtube.length||[...platforms.values()].some(queue=>queue.length)){
  for(const queue of platforms.values()){
   if(youtube.length)rotation.push(youtube.shift());
   if(queue.length)rotation.push(queue.shift());
  }
  if(!platforms.size)rotation.push(...youtube.splice(0));
 }
 groups.Video=rotation;
 for(const group of Object.values(groups))group.sort((a,b)=>rank(a)-rank(b));
 const video=[];
 for(let i=0;i<groups.Video.length;i++){
  video.push(groups.Video[i]);
  if(shorts.length&&i%2===0)video.push(shorts.shift());
 }
 groups.Video=[...video,...shorts];
 const items=[];
 while(Object.values(groups).some(g=>g.length)){
  for(const group of [groups.News,groups.Video,groups.Research,groups.News])
   if(group.length)items.push(group.shift());
 }
 return items.slice(0,limit);
}
const jobs=[...sources.map(feed=>({name:feed[0],run:()=>read(feed,extract)})),
 ...channels.map(c=>({name:c.platform+' / '+c.name,run:()=>collect(c,t=>relevant.test(t)||engineering.test(t))}))];
async function pulse(snapshot={items:[]}){
 const unavailable=[];
 const rows=await Promise.all(jobs.map(async job=>{
  try{return await job.run()}
  catch{
   unavailable.push(job.name);
   return snapshot.items.filter(x=>(x.publisherKey||x.source)===job.name&&Date.now()-Date.parse(x.date)<(x.kind==='Video'?120:45)*86400000);
  }
 }));
 const ordered=mix(rows.flat(),[],editionSize+backlogSize);
 return {items:ordered.slice(0,editionSize),more:ordered.slice(editionSize),checked:new Date().toISOString(),unavailable};
}
function validEdition(data,now=Date.now()){
 const age=now-Date.parse(data?.checked);
 const valid=rows=>rows.every(x=>x&&['News','Video','Research'].includes(x.kind)&&typeof x.title==='string'&&
  typeof x.url==='string'&&x.url.startsWith('https://')&&Number.isFinite(Date.parse(x.date)));
 if(!(age>=0&&age<18*3600000)||!Array.isArray(data?.items)||!data.items.length||
    data.items.length>editionSize||!valid(data.items))return null;
 const more=Array.isArray(data.more)&&data.more.length<=backlogSize&&valid(data.more)?data.more:[];
 return {...data,more};
}
async function edition(snapshot,endpoint){
 if(endpoint){
  try{
   const response=await fetch(endpoint,{redirect:'error',signal:AbortSignal.timeout(2300)});
   if(response.ok){
    const data=validEdition(await response.json());
    if(data)return data;
   }
  }catch{}
 }
 return {...await pulse(snapshot),mode:'live'};
}
module.exports={edition,validEdition,pulse,extract,mix,sources,jobs,identity,editionSize,backlogSize};
