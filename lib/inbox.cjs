const {createHmac}=require('node:crypto');
// The socket can only wake the client. Content always requires the member cookie.
function channel(cfg,member){
 return 'sage-dm-'+createHmac('sha256',cfg.salt).update('inbox-v1:'+member.toLowerCase()).digest('hex');
}
function connection(cfg,uid){
 const key=cfg.anon;
 if(!key.startsWith('sb_publishable_')){
   try{if(JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role!=='anon')return null;}
   catch{return null;}
 }
 return {url:cfg.u.replace('https:','wss:')+'/realtime/v1/websocket',key,topic:channel(cfg,uid)};
}
async function wake(cfg,members){
 try{
   const messages=members.map(member=>({topic:channel(cfg,member),event:'refresh',payload:{},private:false}));
   const response=await fetch(cfg.u+'/realtime/v1/api/broadcast',{method:'POST',
     headers:{apikey:cfg.anon,'Content-Type':'application/json'},body:JSON.stringify({messages}),signal:AbortSignal.timeout(1800)});
   return response.ok;
 }catch{return false;}
}
module.exports={connection,wake};
