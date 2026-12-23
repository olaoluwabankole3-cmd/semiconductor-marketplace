const {clean,read}=require('./wire.cjs');
const tech=/\b(?:AI|artificial intelligence|machine learning|LLMs?|deep learning|neural networks?|generative|OpenAI|ChatGPT|robot(?:s|ics|ic)?|quantum|data cent(?:er|re)s?|electronics|hardware|3D printing|brainwaves|computer vision|autonomous vehicles?|supercomput\w*|NVIDIA|Radeon|Ryzen|Snapdragon|CUDA|embedded systems?|microelectronics|software engineering|Linux)\b/i;
const owners=new Map(Object.entries({
 x5gordq:'Seoul Economic Daily',xm13vs:'Euronews',x24kwu6:'Africanews',
 xcx8gf:'India Today',x2mad4m:'AWANI',x2inzdn:'Benzinga'
}));
const peers=[
 ['Blender','video.blender.org','blender_channel',100],
 ['Fedora Podcast','peertube.linuxrocks.online','fedorapodcast',16]
];
const publishers=[
 ['IEEE Spectrum','spectrum.ieee.org'],['MIT Technology Review','technologyreview.com'],
 ['The Verge','theverge.com'],['TechCrunch','techcrunch.com'],['WIRED','wired.com']
];
const channels=[
 ...publishers.map(([name,actor])=>({name,actor,platform:'Bluesky',
  endpoint:'https://public.api.bsky.app/xrpc/app.bsky.feed.getAuthorFeed?actor='+actor+'&limit=35&filter=posts_with_video'})),
 ...peers.map(([name,host,channel,count])=>({name,host,channel,platform:'PeerTube',
  endpoint:'https://'+host+'/api/v1/video-channels/'+channel+'/videos?sort=-publishedAt&nsfw=false&count='+count})),
 ...['semiconductor','artificial intelligence','GPU','robotics'].map(q=>({name:'Dailymotion '+q,platform:'Dailymotion',
  endpoint:'https://api.dailymotion.com/videos?search='+encodeURIComponent(q)+'&fields=id,title,created_time,owner,allow_embed,duration&limit=75&sort=recent&family_filter=1&languages=en'}))
];
function parseVideos(data,c,match,now=Date.now()){
 const items=[];
 function add(text,date,url,source=c.name,portrait=false){
  const time=new Date(date).getTime();
  if(!Number.isFinite(time)||time>now||now-time>(c.channel?100:45)*86400000)return;
  const title=clean(String(text||'').replace(/https?:\/\/\S+/g,'')).replace(/#(?=\w)/g,'').replace(/\b(GPU|CPU) s\b/g,'$1s');
  if(title.length<10||!(tech.test(title)||match(title))||/sponsored|promo code|stock picks?|giveaway|earnings call|crypto trading|free trial|coupon|price target|potato chips/i.test(title))return;
  items.push({source,title:title.length>190?title.slice(0,187).replace(/\s+\S*$/,'')+'…':title,
   url,kind:'Video',date:new Date(time).toISOString(),topic:c.platform,...(portrait?{portrait:true}:{})});
 }
 if(c.platform==='Dailymotion'){
  for(const x of data.list){
   if(!owners.has(x.owner)||x.allow_embed!==true||!/^x[a-z0-9]{5,11}$/.test(x.id)||!(x.duration>=10&&x.duration<=1800))continue;
   add(x.title,x.created_time*1000,'https://www.dailymotion.com/video/'+x.id,owners.get(x.owner));
  }
 }else if(c.platform==='PeerTube'){
  for(const x of data.data){
   if(x.channel?.name!==c.channel||x.privacy?.id!==1||x.nsfw!==false||x.isLive||x.isLocal===false||x.blacklisted||(x.state&&x.state.id!==1)||!/^([\da-f]{8}-([\da-f]{4}-){3}[\da-f]{12})$/.test(x.uuid))continue;
   add(x.name,x.publishedAt,'https://'+c.host+'/videos/watch/'+x.uuid,c.name,x.aspectRatio>0&&x.aspectRatio<1);
  }
 }else{
  for(const {post:x,reason} of data.feed){
   if(reason||x?.author?.handle!==c.actor||x.embed?.$type!=='app.bsky.embed.video#view'||x.record?.reply||x.labels?.length||x.author.labels?.length)continue;
   const path=/^at:\/\/(did:plc:[a-z2-7]{24})\/app\.bsky\.feed\.post\/([a-z2-7]{13})$/.exec(x.uri);
   const ratio=x.embed.aspectRatio;
   const portrait=ratio?.width>0&&ratio?.height>ratio.width;
   if(path&&path[1]===x.author.did)add(x.record.text,x.record.createdAt,'https://bsky.app/profile/'+path[1]+'/post/'+path[2],c.name,portrait);
  }
 }
 return items;
}
async function collect(c,match){
 return read([c.name,c.endpoint],body=>parseVideos(JSON.parse(body),c,match),'application/json');
}
module.exports={channels,collect,parseVideos,tech};
