const c=require('./intake-server.cjs');
const {sources}=require('./pulse.cjs');
const origins=new Set(sources.filter(row=>row[2]!=='Video').map(row=>new URL(row[1]).origin));
origins.add('https://www.tomshardware.com');
function valid(key){
 if(typeof key!=='string'||key.length>502)return false;
 if(key.startsWith('e:'))return c.uuid.test(key.slice(2))&&key===key.toLowerCase();
 if(!key.startsWith('p:https://'))return false;
 const raw=key.slice(2);
 if(!URL.canParse(raw))return false;
 const u=new URL(raw);
 if(u.href!==raw||u.username||u.password||u.hash||u.pathname==='/')return false;
 if(/^https:\/\/(www\.dailymotion\.com\/video\/x[a-z0-9]{5,11}|bsky\.app\/profile\/did:plc:[a-z2-7]{24}\/post\/[a-z2-7]{13}|(peertube\.linuxrocks\.online|video\.blender\.org)\/videos\/watch\/[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(raw))return true;
 if(u.hostname==='www.youtube.com')return /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(raw);
 if(u.hostname==='arxiv.org')return /^https:\/\/arxiv\.org\/abs\/\d{4}\.\d{4,5}(v\d+)?$/.test(raw);
 return origins.has(u.origin)&&u.hostname!=='rss.arxiv.org';
}
async function engage(req,cfg,b,db,send,ok){
 const {op,subject}=b;
 const invalid=()=>send(400,'Invalid feed request.');
 if(!['summary','like','unlike','comment','remove','thread','repost'].includes(op))return invalid();
 const p={};
 if(op==='summary'){
  if(!Array.isArray(b.subjects)||!b.subjects.length||b.subjects.length>60||!b.subjects.every(valid))return invalid();
  p.subjects=[...new Set(b.subjects)];
 }else{
  if(!valid(subject))return invalid();
  p.subject=subject;
  if(op==='remove'){
   if(!c.uuid.test(b.id))return invalid();
   p.id=b.id;
  }
  if(op==='thread'){
   if(!Number.isSafeInteger(b.offset??0)||b.offset<0||b.offset>100000)return invalid();
   p.offset=b.offset||0;
  }
  if(op==='comment'||op==='repost'){
   p.message=c.field(b.message??'',600,op==='comment'?1:0);
   if(op==='repost')p.origin=req.headers.origin;
   if(!await c.rate(req,cfg,'login',16,op==='comment'?'discussion':'feed-repost'))return send(429,'Please wait before posting again.');
  }
 }
 try{return ok(await db('rpc/sage_feed_engage','POST',{op,p}))}
 catch(e){if(e.status===409&&op==='repost')return send(409,'Already reposted. Check My posts.');throw e}
}
module.exports={engage,valid};
