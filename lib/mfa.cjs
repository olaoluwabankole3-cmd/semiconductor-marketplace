'use strict';
// Supabase Auth owns the TOTP secrets, challenge checks and assurance upgrades.
// The browser never gets bearer tokens. A pending login cannot act as a session.
const {createHmac,timingSafeEqual,randomUUID}=require('node:crypto');
const c=require('./intake-server.cjs');
// Enable only for the live SAGE database. Never enable a preview or cohort.
const enabled=cfg=>cfg.u==='https://zbzhaotfcqylybblzsib.supabase.co'&&
 process.env.VERCEL_ENV==='production'&&process.env.SAGE_COHORT!=='true';
const goodToken=t=>typeof t==='string'&&/^[A-Za-z0-9_.-]{20,3400}$/.test(t);
const verified=user=>(user?.factors||[]).filter(f=>f.status==='verified'&&f.factor_type==='totp'&&c.uuid.test(f.id));
const choices=user=>verified(user).map(f=>({id:f.id,name:/^SAGE [0-9a-f]{6}$/.test(f.friendly_name)?f.friendly_name:'Authenticator '+f.id.slice(0,6)}));
const sign=(cfg,s)=>createHmac('sha256',cfg.salt).update('sage-mfa-v1/'+s).digest('base64url');
const pendingCookie=(value,ttl)=>'__Host-sage-step='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+ttl;
const clear=()=>pendingCookie('',0);
function begin(cfg,session,kind){
 const t=session?.access_token;
 if(!enabled(cfg)||!verified(session?.user).length)return null;
 if(!goodToken(t))throw Error('Invalid session');
 const text=kind+'~'+(Date.now()+300000)+'~'+t;
 return pendingCookie(text+'~'+sign(cfg,text),300);
}
function pending(req,cfg){
 const match=String(req.headers.cookie||'').match(/(?:^|;\s*)__Host-sage-step=((password|google|founder)~(\d{13})~([a-zA-Z0-9_.-]{20,3400}))~([A-Za-z0-9_-]{43})(?:;|$)/);
 if(!match||Number(match[3])<=Date.now()||!timingSafeEqual(Buffer.from(match[5]),Buffer.from(sign(cfg,match[1]))))return null;
 return {kind:match[2],token:match[4]};
}
function append(res,cookie){
 const current=res.getHeader('Set-Cookie');
 res.setHeader('Set-Cookie',[...(current?[current].flat():[]),cookie]);
}
function auth(cfg,token,path,method='GET',data){
 return c.request(cfg,'/auth/v1/'+path,{token,auth:true,method,data,timeout:4500});
}
function reason(status,message){throw Object.assign(Error(message),{mfaStatus:status});}
function check(r,fallback){
 if(r.status===429)reason(429,'Too many attempts. Wait a few minutes before trying again.');
 if(!r.ok||!r.data){
  if(fallback&&[400,403,404,422].includes(r.status))reason(400,fallback);
  if(r.status===401)reason(401,'Your session expired. Please sign in again.');
  reason(503,'Authenticator service unavailable. Please try again.');
 }
 return r.data;
}
async function userFor(cfg,t){
 const user=check(await auth(cfg,t,'user'));
 if(!c.uuid.test(user.id)||!user.email_confirmed_at)reason(401,'Please sign in again.');
 return user;
}
async function rate(req,cfg,uid,kind){
 const gateway={...cfg,session:undefined};
 if(!await c.rate(req,gateway,'login',15,kind)||!await c.identityRate(gateway,uid,kind))
  reason(429,'Too many attempts. Try again later.');
}
async function upgrade(cfg,t,uid,id,code){
 if(!c.uuid.test(id)||typeof code!=='string'||!/^[0-9]{6}$/.test(code))
  reason(400,'Enter the six digits from your authenticator.');
 const path='factors/'+id+'/';
 const challenge=check(await auth(cfg,t,path+'challenge','POST',{}),'Start again with a current authenticator.');
 if(!c.uuid.test(challenge.id))reason(503,'Unable to start verification. Please retry.');
 const session=check(await auth(cfg,t,path+'verify','POST',{challenge_id:challenge.id,code}),
  'That code didn’t work. Check the selected authenticator and try the next code.');
 const token=session.access_token;
 if(!goodToken(token)||session.user?.id!==uid||!Number.isFinite(session.expires_in)||session.expires_in<=0)
  reason(503,'Could not confirm verification. Please sign in again.');
 // Verify with the database as well. Never authorise using a decoded token alone.
 const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));
 if(claims.sub!==uid||claims.aal!=='aal2'||!await c.access({...cfg,session:undefined},token))
  reason(403,'Could not confirm access. Please sign in again.');
 return session;
}
function choose(user,id){
 const list=verified(user);
 const choice=list.find(f=>f.id===id)||(!id&&list.length===1?list[0]:null);
 if(!choice)reason(400,'Select an authenticator linked to this account.');
 return choice.id;
}
function save(res,s){
 c.cookie(res,s.access_token,Math.min(s.user.email?.endsWith('@members.fusein.invalid')?3600:900,Math.floor(s.expires_in)));
 append(res,clear());
}
async function login(req,res,cfg,b){
 const step=pending(req,cfg);
 if(b.action==='mfaCancel'){
  res.setHeader('Set-Cookie',clear());
  if(step)await auth(cfg,step.token,'logout?scope=local','POST').catch(()=>{});
  return c.send(res,200,{cancelled:true});
 }
 if(!step)reason(401,'Verification expired. Please sign in again.');
 const user=await userFor(cfg,step.token);
 if(b.action==='mfaPending')return c.send(res,200,{factors:choices(user)});
 await rate(req,cfg,user.id,'mfa-login');
 const session=await upgrade(cfg,step.token,user.id,choose(user,b.factor),b.otp);
 const founder=step.kind==='founder';
 if(founder&&!await c.access({...cfg,session:undefined},session.access_token,true))
  reason(403,'Founder access is required.');
 if(step.kind==='google'&&await c.access({...cfg,session:undefined},session.access_token,true))
  reason(403,'Please use your SAGE password.');
 save(res,session);
 return c.send(res,200,{signedIn:true,...(founder?{founder:true}:{})});
}
async function recentPassword(cfg,user,password){
 if(typeof password!=='string'||password.length<1||password.length>256||!user.email)
  reason(400,'Enter your current SAGE password.');
 const fresh=check(await auth({...cfg,session:undefined},undefined,'token?grant_type=password','POST',
   {email:user.email,password}),'Check your current SAGE password.');
 if(fresh.user?.id!==user.id||!goodToken(fresh.access_token))reason(403,'Could not confirm your identity.');
 await auth(cfg,fresh.access_token,'logout?scope=local','POST').catch(()=>{});
}
async function manage(req,res,cfg,b,uid){
 const ok=data=>c.send(res,200,data);
 const t=cfg.session;
 const user=await userFor(cfg,t);
 if(user.id!==uid)reason(401,'Please sign in again.');
 const list=choices(user);
 if(b.action==='mfaStatus')return ok({factors:list});
 if(b.action==='mfaConfirm'){
  await rate(req,cfg,uid,'mfa-confirm');
  if(!(user.factors||[]).some(f=>f.id===b.factor&&f.factor_type==='totp'&&f.status==='unverified'))
   reason(400,'This setup expired. Check account security and start again.');
  const session=await upgrade(cfg,t,uid,b.factor,b.otp);
  save(res,session);
  return ok({enabled:true});
 }
 if(b.action==='mfaRemove'){
  await rate(req,cfg,uid,'mfa-change');
  const target=choose(user,b.remove);
  const session=await upgrade(cfg,t,uid,choose(user,b.factor),b.otp);
  const token=session.access_token;
  // Revoke older sessions before removing a factor, especially the last one.
  const revoke=await auth(cfg,token,'logout?scope=others','POST');
  if(!revoke.ok)reason(503,'Could not secure your other sessions. Try again.');
  check(await auth(cfg,token,'factors/'+target,'DELETE'),'Could not remove this authenticator. Please retry.');
  await auth(cfg,token,'logout?scope=local','POST').catch(()=>{});
  c.cookie(res,'',0);append(res,clear());
  return ok({signedOut:true});
 }
 if(b.action!=='mfaEnroll')reason(400,'Unknown request.');
 if(list.length>=2)reason(400,'Two authenticators are already set up.');
 await rate(req,cfg,uid,'mfa-change');
 // Require fresh proof. A session cookie alone cannot add a new device.
 let token=t;
 if(!list.length)await recentPassword(cfg,user,b.password);
 else{
  const session=await upgrade(cfg,t,uid,choose(user,b.factor),b.otp);
  token=session.access_token;save(res,session);
 }
 for(const f of user.factors||[]){
  if(f.status==='unverified'&&f.factor_type==='totp'&&c.uuid.test(f.id)&&/^SAGE [0-9a-f]{6}$/.test(f.friendly_name))
   await auth(cfg,token,'factors/'+f.id,'DELETE');
 }
 const name='SAGE '+randomUUID().slice(0,6);
 const obj=check(await auth(cfg,token,'factors','POST',{factor_type:'totp',friendly_name:name,issuer:'SAGE'}),
    'Could not add the authenticator. Check your existing devices and retry.');
 const {qr_code:svg,secret}=obj.totp||{};
 if(!c.uuid.test(obj.id)||typeof svg!=='string'||svg.length>1024*1024||!svg.includes('<svg')||
   typeof secret!=='string'||!/^[A-Z2-7]{16,128}=*$/.test(secret))reason(503,'Could not load setup. Please try again.');
 return ok({id:obj.id,name,qr:'data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64'),secret});
}
// A separately issued password session used to replace recovery material must also be AAL2.
async function freshToken(req,cfg,grant,b){
 if(!enabled(cfg)||!verified(grant.user).length)return grant.access_token;
 await rate(req,cfg,grant.user.id,'mfa-change');
 try{return (await upgrade(cfg,grant.access_token,grant.user.id,choose(grant.user,b.factor),b.otp)).access_token;}
 catch(e){await auth(cfg,grant.access_token,'logout?scope=local','POST').catch(()=>{});throw e;}
}
module.exports={enabled,begin,append,clear,choices,login,manage,freshToken};
