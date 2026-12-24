const {createHash,randomBytes,timingSafeEqual}=require('node:crypto');
const c=require('./intake-server.cjs');
const {emailHandle,validEmail,suffix}=require('./accounts.cjs');
const verifierCookie='__Host-sage-google-verifier';
const callbackPath='/api/google-auth';

function originFor(req){
 const origin=process.env.SAGE_GOOGLE_ORIGIN||'https://sagenetwork.site';
 return process.env.SAGE_COHORT!=='true'&&/^https:\/\/[a-z0-9.-]+$/.test(origin)&&
  origin==='https://'+req.headers.host?origin:null;
}
const testKeyPattern=/^[0-9a-f]{48}$/;
function enabled(req,testKey){
 const origin=originFor(req);
 if(!origin||process.env.SAGE_GOOGLE_AUTH==='true')return origin;
 const stored=process.env.SAGE_GOOGLE_TEST_KEY;
 return typeof testKey==='string'&&testKeyPattern.test(testKey)&&testKeyPattern.test(stored??'')&&
  timingSafeEqual(Buffer.from(testKey),Buffer.from(stored))?origin:null;
}
function temporaryCookie(value,age){
 return verifierCookie+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
}
async function start(req,res,cfg,b){
 const origin=enabled(req,b.googleTestKey);
 if(!origin)return c.send(res,404,{message:'Google signup is unavailable.'});
 if(b.accepted!==true)return c.send(res,400,{message:'Confirm the member visibility notice.'});
 if(!await c.rate(req,cfg,'login',12,'google-start'))return c.send(res,429,{message:'Too many attempts. Try again later.'});
 const verifier=randomBytes(32).toString('base64url');
 const params=new URLSearchParams({provider:'google',redirect_to:origin+callbackPath,
  code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'s256',prompt:'select_account'});
 res.setHeader('Set-Cookie',temporaryCookie(verifier,600));
 return c.send(res,200,{url:cfg.u+'/auth/v1/authorize?'+params});
}
function finish(res,result,session){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('Referrer-Policy','no-referrer');
 if(session)c.cookie(res,session.access_token,Math.min(3600,Math.floor(session.expires_in)));
 const cookie=res.getHeader('Set-Cookie');
 res.setHeader('Set-Cookie',[...(cookie?[cookie]:[]),temporaryCookie('',0)]);
 res.setHeader('Location','/app/'+(result?'?google='+result:''));
 return res.status(303).end();
}
async function callback(req,res){
 if(req.method!=='GET')return c.send(res,405,{message:'GET required.'});
 const cfg=c.config();
 if(!originFor(req)||!cfg||(process.env.SAGE_GOOGLE_AUTH!=='true'&&
  !testKeyPattern.test(process.env.SAGE_GOOGLE_TEST_KEY??'')))return finish(res,'unavailable');
 const params=new URL(req.url,'https://sagenetwork.site').searchParams;
 const code=params.get('code'),verifier=String(req.headers.cookie||'').match(/(?:^|;\s*)__Host-sage-google-verifier=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1];
 if(params.has('error'))return finish(res,params.get('error')==='access_denied'?'cancelled':'retry');
 if(!verifier||!c.uuid.test(code??'')||params.getAll('code').length!==1)return finish(res,'retry');
 let session;
 try{
  const result=await c.request(cfg,'/auth/v1/token?grant_type=pkce',{auth:true,method:'POST',data:{auth_code:code,code_verifier:verifier}});
  session=result.data;
  if(!result.ok||!session?.user?.email_confirmed_at||!Number.isFinite(session.expires_in)||session.expires_in<1||
    !/^[A-Za-z0-9_.-]{20,4096}$/.test(session.access_token??''))return finish(res,'retry');
  const email=(session.user.email||'').trim().toLowerCase();
  if(validEmail(email)){
   const admission=await c.request(cfg,'/rest/v1/rpc/sage_google_admit',{
    method:'POST',token:session.access_token,data:{alias_email:emailHandle(email)+suffix}
   });
   if(admission.ok&&admission.data==='ok'&&await c.access(cfg,session.access_token))return finish(res,'',session);
   if(admission.ok&&admission.data==='existing')return finish(res,'existing');
   if(admission.ok&&admission.data==='denied')return finish(res,'denied');
  }
  return finish(res,'unavailable');
 }catch{
  return finish(res,'unavailable');
 }finally{
  if(session?.access_token&&!cfg.session){
   await c.request(cfg,'/auth/v1/logout?scope=local',{auth:true,method:'POST',token:session.access_token,timeout:2000}).catch(()=>null);
  }
 }
}

module.exports={enabled,start,callback};
