// Only publisher-supplied RSS metadata leaves the server. No article bodies.
const feeds=[
 ['EE Times','https://www.eetimes.com/feed/'],
 ['IEEE Spectrum','https://spectrum.ieee.org/feeds/topic/semiconductors.rss'],
 ['Electronics Weekly','https://www.electronicsweekly.com/feed/'],
 ["Tom’s Hardware",'https://www.tomshardware.com/feeds.xml']
];
function clean(s){
 const named={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',rsquo:'’',lsquo:'‘',ndash:'–',mdash:'—',ldquo:'“',rdquo:'”'};
 return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(all,key)=>{
  if(key[0]!=='#')return Object.hasOwn(named,key)?named[key]:all;
  const n=Number(key.slice(1).replace(/^x/i,'0x'));
  return n>=32&&n<=0x10ffff?String.fromCodePoint(n):'';
 }).replace(/\s+/g,' ').trim();
}
function parse(xml,[source,feed],now=Date.now()){
 const items=[];
 for(const chunk of xml.split(/<item(?:\s[^>]*)?>/i).slice(1,61)){
  const tag=k=>clean(chunk.match(new RegExp('<'+k+'[^>]*>([\\s\\S]*?)</'+k+'>','i'))?.[1]||'');
  const title=tag('title'),time=Date.parse(tag('pubDate'));
  if(!title||title.length>280||!Number.isFinite(time)||time>now||now-time>45*86400000)continue;
  if(/sponsored|promo code|black friday|coupon|best deals|off at amazon|cyber monday|prime day|lowest price|price drop|save \$|% off/i.test(title))continue;
  if(source==='Tom’s Hardware'&&!/\b(chips?|chiplets?|semiconductors?|fabs?|foundr\w*|wafer\w*|silicon|architectur\w*|transistors?|lithography|RISC-V|FPGA|ASIC|HBM\d*\w?|DRAM|NAND|EUV|process node|die shrink|\d+nm|accelerators?|packaging|tape.out)\b/i.test(title))continue;
  const topic=/DRAM|NAND|HBM|memory|DDR\d/i.test(title)?'Memory':
   /wafer|lithograph|fab\b|foundr|TSMC|packag|EUV|transistor|process node/i.test(title)?'Fabrication':
   /chiplet|RISC-V|ASIC|FPGA|RTL\b|EDA\b|SoC\b|architectur|silicon photonic/i.test(title)?'Design':
   /processor|CPU|GPU|accelerator|Ryzen|Xeon|Nvidia|AMD\b|Intel\b/i.test(title)?'Compute':'Industry';
  if(source!=='IEEE Spectrum'&&topic==='Industry'&&!/chips?\b|semiconductor|microcontroller|MOSFET|GaN\b|SiC\b|silicon|integrated circuit|quantum/i.test(title))continue;
  try{
   const link=new URL(tag('link'));
   if(link.origin!==new URL(feed).origin||link.username||link.password||link.href.length>1024)continue;
   link.hash='';
   for(const key of [...link.searchParams.keys()])if(/^(utm_|fbclid$|gclid$)/i.test(key))link.searchParams.delete(key);
   if(link.href.length>500)continue;
   items.push({title,source,topic,url:link.href,date:new Date(time).toISOString()});
  }catch{}
 }
 return items;
}
async function read(feed,parser=parse,accept='application/rss+xml,application/xml,text/xml'){
 const response=await fetch(feed[1],{redirect:'error',signal:AbortSignal.timeout(6000),headers:{Accept:accept}});
 if(!response.ok)throw Error('Feed unavailable');
 const buffers=[];let size=0;
 for await(const part of response.body){
  size+=part.length;if(size>2000000)throw Error('Feed too large');
  buffers.push(part);
 }
 return parser(Buffer.concat(buffers).toString(),feed);
}
async function wire(){
 const groups=await Promise.allSettled(feeds.map(feed=>read(feed)));
 const seen=new Set();
 return groups.flatMap(r=>r.status==='fulfilled'?r.value:[]).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).filter(item=>{
  const key=item.title.toLowerCase().replace(/\W/g,'');
  if(!key||seen.has(key)||seen.has(item.url))return false;
  seen.add(key);seen.add(item.url);return true;
 }).slice(0,28);
}
module.exports={parse,wire,feeds,clean,read};
