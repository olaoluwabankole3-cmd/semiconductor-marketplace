'use strict';
const {createHmac,randomInt}=require('node:crypto');
const c=require('./intake-server.cjs');
const enabled=()=>process.env.SAGE_EMAIL_CODES==='true'&&!!process.env.SAGE_RESEND_KEY;
const sign=(cfg,...parts)=>createHmac('sha256',cfg.salt).update(JSON.stringify(['sage-mail-v1',...parts])).digest('hex');
async function operation(cfg,operation,alias_key,purpose,proof){
 const r=await c.request(cfg,'/rest/v1/rpc/sage_email_code',{method:'POST',data:{operation,alias_key,purpose,proof}});
 if(!r.ok||typeof r.data!=='boolean')throw Error('Email verification unavailable');
 return r.data;
}
async function send(req,res,cfg,address,alias,purpose){
 if(!enabled()||!['register','recover'].includes(purpose))return c.send(res,400,{message:'Email codes are unavailable.'});
 const generic=()=>c.send(res,200,{ok:true,message:'If eligible, your code will arrive shortly. Check spam too.'});
 if(!await c.rate(req,cfg,'login',6,'email-code'))return c.send(res,429,{message:'Please wait before requesting another code.'});
 for(const [scope,limit] of [[alias,3],['all',4]]){
  const r=await c.request(cfg,'/rest/v1/rpc/gateway_rate',{method:'POST',data:{p_key:sign(cfg,'limit',scope),p_scope:'login',p_limit:limit}});
  if(!r.ok||r.data!==true)return generic();
 }
 const allowed=await c.request(cfg,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address}});
 if(!allowed.ok||allowed.data!==false)return generic();
 const code=randomInt(10000000,100000000).toString();
 if(!await operation(cfg,'issue',alias,purpose,sign(cfg,alias,purpose,code)))return generic();
 const task=purpose==='recover'?'reset your password':'verify your email';
 const r=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
  headers:{Authorization:'Bearer '+process.env.SAGE_RESEND_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({from:'SAGE <accounts@auth.sagenetwork.site>',to:[address],subject:'Your SAGE security code',
   text:'Use '+code+' to '+task+' on sagenetwork.site. It expires in 10 minutes. Never share this code. If you did not request it, ignore this email.'})});
 if(!r.ok)throw Error('Email delivery unavailable');
 return generic();
}
module.exports={enabled,operation,send,sign};
