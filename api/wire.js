const {wire}=require('../lib/wire.cjs');
const pulse=require('../lib/pulse.cjs');

async function liveSupabaseEdition(){
 const url=process.env.FUSEIN_SUPABASE_URL;
 const key=process.env.FUSEIN_PUBLISHABLE_KEY;
 if(url!=='https://zbzhaotfcqylybblzsib.supabase.co'||!key)return null;
 try{
  const response=await fetch(url+'/rest/v1/pulse_snapshot?id=eq.1&select=edition',{
   headers:{apikey:key},redirect:'error',signal:AbortSignal.timeout(2300)
  });
  if(!response.ok)return null;
  const [row]=await response.json();
  return row?.edition?.mode==='supabase'?pulse.validEdition(row.edition):null;
 }catch{return null}
}
module.exports=async(req,res)=>{
 if(req.method!=='GET')return res.status(405).end();
 if(req.query?.pulse==='1'){
  const production=process.env.VERCEL_ENV==='production';
  const endpoint=process.env.SAGE_PULSE_EDITION||
   (production?'https://sage-pulse-live.olaoluwabankole3.workers.dev/edition.json':undefined);
  const primary=production?await liveSupabaseEdition():null;
  const data=primary||await pulse.edition(require('../lib/pulse-videos.json'),endpoint);
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cache-Control',primary?'public, max-age=60, s-maxage=300, stale-while-revalidate=300':'public, max-age=30, s-maxage=60');
  return res.status(200).json(data);
 }
 const items=await wire();
 res.setHeader('Cache-Control',items.length?'public, max-age=300, s-maxage=1800, stale-while-revalidate=21600':'public, max-age=60, s-maxage=120');
 res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(200).json({items,checked:new Date().toISOString()});
};
