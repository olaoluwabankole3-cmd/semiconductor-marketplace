const {wire}=require('../lib/wire.cjs');

async function stagingEdition(){
 const url=process.env.FUSEIN_SUPABASE_URL;
 const key=process.env.FUSEIN_PUBLISHABLE_KEY;
 if(url!=='https://ftebgucyoplxavcduxbc.supabase.co'||!key)throw Error('Staging Pulse is not configured');
 const response=await fetch(url+'/rest/v1/pulse_snapshot?id=eq.1&select=edition',{
  headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(5000)
 });
 if(!response.ok)throw Error('Staging edition unavailable');
 const [snapshot]=await response.json();
 if(snapshot?.edition?.mode!=='supabase'||!snapshot.edition.items?.length)throw Error('Staging edition has not published');
 return snapshot.edition;
}
module.exports=async(req,res)=>{
 if(req.method!=='GET')return res.status(405).end();
 if(req.query?.pulse==='1'){
  if(process.env.VERCEL_ENV==='preview'&&process.env.SAGE_PULSE_BACKEND==='supabase'){
   res.setHeader('X-Content-Type-Options','nosniff');
   res.setHeader('Cache-Control','no-store');
   try{return res.status(200).json(await stagingEdition())}
   catch{return res.status(503).json({error:'The staging Pulse edition is temporarily unavailable.'})}
  }
  const endpoint=process.env.SAGE_PULSE_EDITION||
   (process.env.VERCEL_ENV==='production'?'https://sage-pulse-live.olaoluwabankole3.workers.dev/edition.json':undefined);
  const data=await require('../lib/pulse.cjs').edition(require('../lib/pulse-videos.json'),endpoint);
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control',data.items.length?'public, max-age=300, s-maxage=1800, stale-while-revalidate=3600':'public, max-age=30, s-maxage=60');
  return res.status(200).json(data);
 }
 const items=await wire();
 res.setHeader('Cache-Control',items.length?'public, max-age=300, s-maxage=1800, stale-while-revalidate=21600':'public, max-age=60, s-maxage=120');
 res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(200).json({items,checked:new Date().toISOString()});
};
