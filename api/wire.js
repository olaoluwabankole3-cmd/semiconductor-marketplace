const {wire}=require('../lib/wire.cjs');
module.exports=async(req,res)=>{
 if(req.method!=='GET')return res.status(405).end();
 const items=await wire();
 res.setHeader('Cache-Control',items.length?'public, max-age=300, s-maxage=1800, stale-while-revalidate=21600':'public, max-age=60, s-maxage=120');
 res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(200).json({items,checked:new Date().toISOString()});
};
