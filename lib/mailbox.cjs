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
async function send(req,res,cfg,address,alias,purpose,auth){
 const enrolling=purpose==='enroll'&&!!auth?.fresh&&!!auth.session;
 if(!enabled()||(!enrolling&&!['register','recover'].includes(purpose)))return c.send(res,400,{message:'Email codes are unavailable.'});
 const reply=(status,message,retryAfter)=>{
  res.setHeader('Retry-After',String(retryAfter));
  return c.send(res,status,{ok:status===200,message,retryAfter});
 };
 const unavailable=delay=>reply(503,'We couldn’t send a code. Please try again after the countdown.',delay);
 let delay=30;
 try{
 if(!await c.rate(req,cfg,'login',12,'email-code')){
  return reply(429,'Too many requests from this network. Try again after the countdown.',3600-Math.floor(Date.now()/1000)%3600);
 }
 const allowed=enrolling?{ok:true,data:false}:await c.request(cfg,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address}});
 if(!allowed.ok||typeof allowed.data!=='boolean')return unavailable(delay);
 const code=randomInt(10000000,100000000).toString();
 const result=enrolling?await c.request(cfg,'/rest/v1/rpc/sage_member_mail',{method:'POST',token:auth.fresh,data:{
  op:'issue',alias_key:alias,proof:sign(cfg,alias,'enroll',auth.session,code)
 }}):await c.request(cfg,'/rest/v1/rpc/sage_request_mail',{method:'POST',data:{
  alias_key:alias,purpose,proof:sign(cfg,alias,purpose,code),invited:allowed.data
 }});
 const state=result.data;
 if(!result.ok||!state)return unavailable(delay);
 if(Number.isInteger(state.wait)&&state.wait>0)return reply(429,state.full?'Daily email limit reached. Try again after the countdown.':'A code was requested recently. Please wait before trying again.',state.wait);
 if(!Number.isInteger(state.delay)||state.delay<1||typeof state.issued!=='boolean')return unavailable(delay);
 delay=state.delay;
 // Identical public responses protect registered, invited and founder addresses.
 const accepted=()=>reply(200,purpose==='register'
  ?'Request received. For a new address, check your inbox and spam for an 8-digit code. Already have an account? Sign in instead.'
  :'Request received. Check your inbox and spam. Only verified accounts get reset emails. You can also use your private recovery code.',delay);
 if(!state.issued)return accepted();
 const task=enrolling?'enable password recovery for your existing account':purpose==='recover'?'reset your password':'verify your email';
 const r=await fetch('https://api.resend.com/emails',{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
  headers:{Authorization:'Bearer '+process.env.SAGE_RESEND_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({from:'SAGE <accounts@auth.sagenetwork.site>',to:[address],subject:'Your SAGE security code',
   text:'Use '+code+' to '+task+' on sagenetwork.site. It expires in 10 minutes. Never share this code. If you did not request it, ignore this email.'})});
 if(!r.ok){
  console.warn('Mail provider rejected request',r.status);
  return unavailable(delay);
 }
 return enrolling?reply(200,'Code sent. Check your inbox or spam and enter the eight digits here within 10 minutes.',delay):accepted();
 }catch{
  return reply(503,'We couldn’t confirm delivery. Check your inbox before retrying.',delay);
 }
}
module.exports={enabled,operation,send,sign};
