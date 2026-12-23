const {clean,read}=require('./wire.cjs');

const channels=[
 {name:'ElectroBOOM',id:'UCJ0-OtVpF0wOKEqT2Z1HEtA',limit:12},
 {name:'GreatScott!',id:'UC6mIxFTvXkWQVEHPsEdflzQ',limit:12},
 {name:'BigCliveDotCom',id:'UCtM5z2gkrGRuWd0JQMx76qA',limit:12},
 {name:'Fireship',id:'UCsBjURrPoezykLs9EqgamOA',limit:4,archive:true},
];
const technical=/\b(?:AI|Linux|hardware|software|technology|tech|chips?|semiconductors?|code|coding|programming|debug\w*|circuits?|breadboards?|electr\w*|LEDs?|energy|voltage|experiments?|processors?|antenna|transistors?|solder\w*|PCBs?|batter(?:y|ies)|power\w*|screens?|displays?|laptops?|computers?|gadgets?|charg\w*|static|capacitors?|resistors?|nitride|phosphide|Big O|CrowdStrike|maths?)\b/i;
const promotion=/\bsponsored\b|\bpromo code\b|\bgiveaway\b|\baffiliate link\b|#ad\b|\bcrypto trading\b/i;

function parseShorts(xml,channel,now=Date.now()){
 const items=[];
 for(const entry of xml.split('<entry>').slice(1,16)){
  const raw=name=>entry.match(new RegExp('<'+name+'>([\\s\\S]*?)</'+name+'>'))?.[1]||'';
  const id=raw('yt:videoId');
  const short=entry.match(/<link\s+rel="alternate"\s+href="https:\/\/www\.youtube\.com\/shorts\/([\w-]{11})"\s*\/?\s*>/);
  if(!short||id!==short[1]||raw('yt:channelId')!==channel.id)continue;
  const text=clean(raw('title'));
  if(promotion.test(text)||!technical.test(text))continue;
  const title=text.replace(/\s*#[\p{L}\d_]+/gu,' ').replace(/\s+/g,' ').trim();
  const time=Date.parse(raw('published'));
  const age=now-time;
  if(title.length<7||title.length>210||!Number.isFinite(time)||age<0||age>86_400_000*(channel.archive?1100:120))continue;
  items.push({source:channel.name,title,url:'https://www.youtube.com/watch?v='+id,date:new Date(time).toISOString(),
   kind:'Video',topic:'YouTube',short:true,portrait:true});
  if(items.length===channel.limit)break;
 }
 return items;
}
const shortJobs=channels.map(channel=>({
 name:'YouTube Shorts / '+channel.name,
 run:now=>read([channel.name,'https://www.youtube.com/feeds/videos.xml?playlist_id=UUSH'+channel.id.slice(2)],
  xml=>parseShorts(xml,channel,now))
}));
module.exports={shortJobs,parseShorts};
