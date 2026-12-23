const {clean}=require('./wire.cjs');
const current='https://fosdem.org';
const archive='https://archive.fosdem.org';
const tracks=['FPGA and VLSI','RISC-V'];

async function page(origin,path){
 const signal=AbortSignal.timeout(6000);
 const request=url=>fetch(url,{redirect:'manual',signal,headers:{Accept:'text/html'}});
 let response=await request(origin+path);
 if(origin===current&&[301,302,307,308].includes(response.status)&&response.headers.get('Location')===archive+path){
  await response.body?.cancel();
  origin=archive;
  response=await request(origin+path);
 }
 if(response.status===404){
  await response.body?.cancel();
  return null;
 }
 if(!response.ok||Number(response.headers.get('Content-Length'))>150_000){
  await response.body?.cancel();
  throw Error('FOSDEM page unavailable or too large');
 }
 const body=await response.text();
 if(body.length>150_000)throw Error('FOSDEM page is too large');
 return {origin,body};
}

function recording(html,path,year,now){
 const video=Array.from(html.matchAll(new RegExp(
  '<source\\s+src="(https://video\\.fosdem\\.org/'+year+'/[a-z0-9_.%/-]+\\.(?:mp4|webm))"','ig')),match=>match[1]);
 const mediaUrl=video.find(url=>url.toLowerCase().endsWith('.mp4'))||video[0];
 if(!mediaUrl)return null;
 const title=clean(html.match(/<h1>([^<]+)<\/h1>/)?.[1]||'');
 const date=Date.parse(html.match(/class="value-title" title="([^"]+)"/)?.[1]||'');
 if(!title||title.length>260||!Number.isFinite(date)||date>now||/^(?:welcome to\b|opening remarks|closing remarks)/i.test(title))return null;
 return {source:'FOSDEM',title,date:new Date(date).toISOString(),url:current+path,mediaUrl,kind:'Video',topic:'FOSDEM'};
}

async function readTrack(year,track,now){
 const index=await page(current,'/'+year+'/schedule/');
 if(!index)return [];
 const trackLinks=index.body.matchAll(new RegExp('<a href="(/'+year+'/schedule/track/[\\w-]+/)">([^<]+)</a>','g'));
 const selected=Array.from(trackLinks).find(([, , label])=>label===track);
 if(!selected)return [];
 const schedule=await page(index.origin,selected[1]);
 if(!schedule)return [];
 const links=schedule.body.matchAll(new RegExp('href="(/'+year+'/schedule/event/[\\w%-]+/)"','g'));
 // FOSDEM lists each talk twice. Keep the subrequest budget for two years under 50.
 const paths=Array.from(new Set(Array.from(links,match=>match[1]))).slice(0,20);
 const items=[];
 for(let offset=0;offset<paths.length;offset+=5){
  const batch=await Promise.all(paths.slice(offset,offset+5).map(async path=>{
   const talk=await page(schedule.origin,path);
   return talk&&recording(talk.body,path,year,now);
  }));
  items.push(...batch.filter(Boolean));
 }
 return items.sort((a,b)=>b.date.localeCompare(a.date));
}

async function collectFosdem(track,now=Date.now()){
 const year=new Date(now).getUTCFullYear();
 const items=await readTrack(year,track,now);
 return items.length?items:readTrack(year-1,track,now);
}

module.exports={collectFosdem,tracks};
