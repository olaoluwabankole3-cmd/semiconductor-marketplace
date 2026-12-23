const {wire}=require('../lib/wire.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return res.status(405).end();
 if(req.query?.pulse==='1'){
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
