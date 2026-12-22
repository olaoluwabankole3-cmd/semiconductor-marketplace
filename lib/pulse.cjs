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
  return parse(xml,feed,now).filter(x=>relevant.test(x.title)).map(x=>({...x,kind}));
 const items=[];
 const day=xml.match(/<pubDate>(.*?)<\/pubDate>/)?.[1];
 for(const block of xml.split(kind==='Video'?'<entry>':'<item>').slice(1,41)){
  const tag=name=>clean(block.split('<'+name+'>')[1]?.split('</'+name+'>')[0]||'');
  const title=tag('title'),time=Date.parse(kind==='Video'?tag('published'):tag('pubDate')||day);
  const video=kind==='Video';
  if(video&&/ceremony|holiday|event highlights|live replay|robotics wall|earnings|webinar registration/i.test(title))continue;
  if(!(relevant.test(title)||(video&&engineering.test(title)))||title.length>260||!Number.isFinite(time)||time>now||now-time>120*86400000)continue;
  const id=tag('yt:videoId');
  const url=kind==='Video'?'https://www.youtube.com/watch?v='+id:tag('link');
  if(kind==='Video'?!/^[\w-]{11}$/.test(id):!/^https:\/\/arxiv\.org\/abs\/\d{4}\.\d{4,5}(v\d+)?$/.test(url))continue;
  items.push({title,source,kind,url,date:new Date(time).toISOString(),topic:kind==='Video'?'YouTube':'Preprint'});
 }
 return items;
}
function mix(rows){
 const seen=new Set(),groups={News:[],Video:[],Research:[]};
 for(const row of [...rows].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date))){
  const key=row.title.toLowerCase().replace(/\W/g,'');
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
 const items=[];
 while(Object.values(groups).some(g=>g.length)){
  for(const group of [groups.News,groups.Video,groups.Research,groups.News])
   if(group.length)items.push(group.shift());
 }
 return items.slice(0,60);
}
async function pulse(snapshot={items:[]}){
 const unavailable=[];
 const rows=await Promise.all(sources.map(async feed=>{
  try{return await read(feed,extract)}
  catch{
   unavailable.push(feed[0]);
   return snapshot.items.filter(x=>x.source===feed[0]&&Date.now()-Date.parse(x.date)<(x.kind==='Video'?120:45)*86400000);
  }
 }));
 return {items:mix(rows.flat()),checked:new Date().toISOString(),unavailable};
}
module.exports={pulse,extract,mix,sources};
