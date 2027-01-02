const {randomBytes,createHash}=require('node:crypto');
const c=require('./intake-server.cjs');
const mail=require('./mailbox.cjs');
const mfa=require('./mfa.cjs');
const suffix='@members.fusein.invalid';
const handle=/^[a-z][a-z0-9_]{2,23}$/;
const reserved=/^(admin|administrator|support|founder|moderator|fusein|sage|security|help|root|staff|official)(_|\d|$)/;
const hash=s=>createHash('sha256').update(s).digest('hex');
const normalize=v=>typeof v==='string'?v.trim().toLowerCase():'';

function signInFailure(res,grant,accessCheck,err){
 const status=grant?.status||0;
 let category;
 if(accessCheck)category=err?'membership_unavailable':'membership_denied';
 else if(!grant)category=err?.name==='TimeoutError'?'timeout':'transport';
 else if(grant.ok)category=grant.data?.user&&!grant.data.user.email_confirmed_at?'confirmation_missing':'invalid_response';
 else if(status===429)category='rate_limited';
 else if(status>=500)category='provider_unavailable';
 else if(!grant.data)category='non_json_response';
 else switch(grant.data.error_code||grant.data.code){
  case 'invalid_credentials':category='credentials_rejected';break;
  case 'captcha_failed':category='challenge_failed';break;
  case 'email_provider_disabled':category='provider_disabled';break;
  case 'over_request_rate_limit':category='rate_limited';break;
  case 'user_banned':case 'email_not_confirmed':category='account_restricted';break;
  default:category='provider_rejected';
 }
 // Keep the original diagnostic deadline. Only fixed labels and status are logged.
 if(Date.now()<Date.UTC(2027,0,1,16))console.warn('SAGE password sign-in',JSON.stringify({status,category}));
 if(category==='rate_limited')return tooMany(res,grant.retryAfter);
 // Use identical messages for all account-specific denials.
 if(['credentials_rejected','account_restricted','membership_denied','confirmation_missing'].includes(category))
  return c.send(res,401,{message:'We couldn’t sign you in. Check your email or username and password.'});
 return unavailable(res);
}

function unavailable(res){
 return c.send(res,503,{message:'Sign-in is temporarily unavailable. Try again in a moment. You don’t need to reset your password.'});
}
function tooMany(res,retryAfter){
 if(retryAfter)res.setHeader('Retry-After',String(retryAfter));
 const minutes=Math.ceil(retryAfter/60);
 const wait=retryAfter?(minutes===1?'in a minute':'in '+minutes+' minutes'):'later';
 return c.send(res,429,{message:'Too many sign-in attempts. Try again '+wait+'.',retryAfter});
}

// Read-only checks can retry after a transient outage. For a password grant, retry
// only if the connection was never established. Never replay an ambiguous write.
async function signInStep(task,deadline,grant=false){
 for(let attempt=0;attempt<2;attempt++){
  const remaining=deadline-Date.now();
  if(remaining<1)throw new DOMException('Sign-in deadline','TimeoutError');
  try{
   const result=await task(Math.min(remaining,7000));
   if(grant||result?.retryAfter||![502,503,504].includes(result?.status)||attempt||deadline-Date.now()<1200)return result;
  }catch(error){
   const code=error.cause?.code;
   const beforeConnect=['EAI_AGAIN','ECONNREFUSED','UND_ERR_CONNECT_TIMEOUT'].includes(code);
   const transient=error.name==='TimeoutError'||[502,503,504].includes(error.status)||
     ['ECONNRESET','ETIMEDOUT','UND_ERR_SOCKET'].includes(code);
   if(attempt||deadline-Date.now()<1200||!(beforeConnect||(!grant&&transient)))throw error;
  }
  await new Promise(resolve=>setTimeout(resolve,180+Math.floor(Math.random()*170)));
 }
}

// The address is a private login identifier only. Never pass it to Auth as
// confirmed contact information or attach it to an invitation.
const aliasPattern=/^em_[a-z0-9]{21}$/;
function emailHandle(address){
 const digest=hash('fusein:email-login:v1:'+address);
 return 'em_'+BigInt('0x'+digest).toString(36).padStart(50,'0').slice(-21);
}
function validEmail(address){
 const [local,domain,...extra]=address.split('@');
 return address.length<=254 && local.length<=64 && !extra.length &&
   /^[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_\x60{|}~-]+)*$/.test(local) &&
   !!domain && !domain.endsWith('.invalid') &&
   /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain);
}
async function accounts(req,res,cfg,b){
 const fail=(status,message)=>c.send(res,status,{message});
 const identifier=normalize(b.username||b.email);
 const {action,password}=b;
 const login=action==='login',deadline=Date.now()+21000;
 const invitation=action==='register'&&process.env.SAGE_COHORT==='true';
 if(invitation&&(typeof b.invitation!=='string'||!/^[a-f0-9]{32}$/.test(b.invitation.trim().toLowerCase())))
   return fail(403,'Enter a valid, unused cohort invitation code.');
 const byEmail=identifier.includes('@');
 if(byEmail&&!validEmail(identifier))return fail(400,'Enter a valid email address.');
 if(!byEmail&&(!handle.test(identifier)||aliasPattern.test(identifier)))return fail(400,'Enter an email or a username of 3–24 letters, digits or underscores, starting with a letter.');
 if(action==='sendCode'){
   if(!byEmail)return fail(400,'Enter an email address.');
   return mail.send(req,res,cfg,identifier,emailHandle(identifier),b.purpose);
 }
 const verifying=byEmail&&mail.enabled()&&(action==='register'||(action==='recover'&&b.emailCode));
 if(verifying&&!/^[0-9]{8}$/.test(String(b.emailCode||'').trim()))return fail(400,'Request and enter the eight-digit email code.');
 if(!byEmail&&action==='register'&&reserved.test(identifier))return fail(409,'Choose another username.');
 if(typeof password!=='string'||!password.length||password.length>256)return fail(400,'Enter your password.');
 if(!(byEmail&&action==='login')&&(password.length<12||Buffer.byteLength(password)>72||password.includes('\0')))return fail(400,'Use at least 12 characters and at most 72 UTF-8 bytes.');
 if(action==='register'&&b.accepted!==true)return fail(400,'Confirm the member visibility notice.');
 const previous=normalize(b.code).replace(/[\s-]/g,'');
 if(action==='recover'&&!verifying&&!/^[a-f0-9]{40}$/.test(previous))return fail(400,'Enter your 40-character recovery code.');
 try{
   if(!await c.rate(req,cfg,action==='register'?'intake':'login',action==='register'?6:16)||
      ((action!=='register'||verifying)&&!await c.identityRate(cfg,identifier,action))){
     // The application rate counters reset at the next UTC hour.
     return login?tooMany(res,3600-Math.floor(Date.now()/1000)%3600):fail(429,'Too many attempts. Please try again later.');
   }
 }catch(error){
   if(login)return unavailable(res);
   throw error;
 }
 if(action!=='login'){
   const issue=await require('./security.cjs').passwordIssue(password,identifier);
   if(issue)return fail(400,issue);
 }
 let legacy=false;
 if(byEmail){
   const lookup=timeout=>c.request(cfg,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address:identifier},timeout});
   const check=login?await signInStep(lookup,deadline).catch(()=>null):await lookup();
   if(!check?.ok||typeof check.data!=='boolean')return login?unavailable(res):fail(503,'Account service unavailable. Try again shortly.');
   legacy=check.data;
   if(legacy&&action==='register')return fail(409,'This email is unavailable. Try signing in.');
   if(legacy&&action==='recover')return fail(400,'Check your email or username and recovery code.');
 }
 const username=byEmail?emailHandle(identifier):identifier;
 const email=legacy?identifier:username+suffix;
 let recovery,mailboxVerified=false;
 const proof=verifying?mail.sign(cfg,username,action,String(b.emailCode).trim()):null;
 if(verifying&&action==='register'&&!await mail.operation(cfg,'consume',username,action,proof))
   return fail(400,'Check the code or request a new one.');
 if(action!=='login'){
   const secret=randomBytes(20).toString('hex');
   const result=await c.request(cfg,'/functions/v1/member-accounts',{method:'POST',data:{
     action,username,password,invitation:invitation?hash(b.invitation.trim().toLowerCase()):undefined,digest:hash(secret),previous:action==='recover'?(proof||hash(previous)):undefined
   }});
   if(!result.ok||result.data?.ok!==true){
     if(invitation&&result.status===403)return fail(403,'Enter a valid, unused cohort invitation code.');
     if(result.status===409)return fail(409,byEmail?'This email is unavailable. Try signing in.':'This username is unavailable. Choose another or sign in.');
     if(result.status===401)return fail(400,verifying?'Check the code or request a new one.':'Check your email or username and recovery code.');
     if(result.status===400)return fail(400,'Choose a different password.');
     return fail(503,'Account service unavailable. Try again shortly.');
   }
   if(verifying&&action==='register'){
     // A delivery outage must never strand a newly created account without its private code.
     try{mailboxVerified=await mail.operation(cfg,'bind',username,'register',hash(secret));}catch{mailboxVerified=false;}
   }
   recovery=secret.match(/.{5}/g).join('-');
 }
 // Preserve the new recovery code if the subsequent password grant is temporarily unavailable.
 let grant,accessCheck=false;
 try{
   const issue=timeout=>c.request(cfg,'/auth/v1/token?grant_type=password',{method:'POST',auth:true,data:{email,password},timeout});
   grant=login?await signInStep(issue,deadline,true):await issue();
   const token=grant.data?.access_token;
   accessCheck=grant.ok&&!!grant.data?.user?.email_confirmed_at&&typeof token==='string'&&/^[A-Za-z0-9_.-]{20,4096}$/.test(token);
   const step=accessCheck&&mfa.begin(cfg,grant.data,'password');
   if(step){
     c.cookie(res,'',0);mfa.append(res,step);
     return c.send(res,200,{signedIn:false,mfaRequired:true,factors:mfa.choices(grant.data.user),recovery});
   }
   const allowed=timeout=>c.access(cfg,token,false,timeout);
   if(accessCheck&&(login?await signInStep(allowed,deadline):await allowed())){
     c.cookie(res,grant.data.access_token,Math.min(legacy?900:3600,grant.data.expires_in||900));
     if(mfa.enabled(cfg))mfa.append(res,mfa.clear());
     return c.send(res,200,{ok:true,recovery,...(verifying&&action==='register'?{mailboxVerified}:{}),signedIn:true});
   }
 }catch(e){
   if(login)return signInFailure(res,grant,accessCheck,e);
   if(!recovery)throw e;
 }
 if(recovery)return c.send(res,200,{ok:true,recovery,...(verifying&&action==='register'?{mailboxVerified}:{}),signedIn:false});
 return signInFailure(res,grant,accessCheck);
}
async function enroll(req,res,cfg,uid,b){
 const fail=(status,message)=>c.send(res,status,{message});
 if(!mail.enabled())return fail(503,'Email recovery setup is temporarily unavailable.');
 const address=normalize(b.username);
 if(!validEmail(address))return fail(400,'Enter your original sign-in email.');
 const alias=emailHandle(address);
 const gateway={...cfg,session:undefined};
 const confirm=b.action==='confirmMailbox';
 if(!await c.rate(req,gateway,'login',12,'member-mail')||!await c.identityRate(gateway,uid,confirm?'recover':'rotate'))
  return fail(429,'Too many attempts. Try again in an hour.');
 const current=await c.request(cfg,'/auth/v1/user',{auth:true,token:cfg.session});
 if(!current.ok)return fail(503,'Could not check your session. Sign in again.');
 if(current.data?.id!==uid||current.data.email!==alias+suffix)
  return fail(400,'Use the email you originally signed up with.');
 if(confirm){
  const code=String(b.emailCode||'').trim();
  if(!/^[0-9]{8}$/.test(code))return fail(400,'Enter the eight-digit code.');
  const result=await c.request(cfg,'/rest/v1/rpc/sage_member_mail',{method:'POST',data:{
   op:'confirm',alias_key:alias,proof:mail.sign(cfg,alias,'enroll',cfg.session,code)
  }});
  if(!result.ok)return fail(503,'Could not verify your code. Please retry.');
  if(result.data?.status!=='enabled')return fail(400,'Check the code and use the same session that requested it. Codes expire in 10 minutes.');
  return c.send(res,200,{verified:true});
 }
 const password=b.password;
 if(typeof password!=='string'||!password.length||Buffer.byteLength(password)>72||password.includes('\0'))
  return fail(400,'Enter your current password.');
 const reserved=await c.request(gateway,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address}});
 if(!reserved.ok||reserved.data!==false)return fail(403,'Email recovery is unavailable for this address.');
 const grant=await c.request(cfg,'/auth/v1/token?grant_type=password',{auth:true,method:'POST',data:{email:current.data.email,password}});
 if(!grant.ok||grant.data?.user?.id!==uid||!grant.data.access_token)
  return fail(grant.status===400?400:503,grant.status===400?'Check your current password.':'Could not confirm your password. Try again later.');
 const fresh=await mfa.freshToken(req,cfg,grant.data,b);
 try{
  return await mail.send(req,res,gateway,address,alias,'enroll',{fresh,session:cfg.session});
 }finally{
  // Discard the temporary password grant, keeping the original member session.
  await c.request(cfg,'/auth/v1/logout?scope=local',{auth:true,method:'POST',token:fresh}).catch(()=>null);
 }
}
module.exports={accounts,suffix,enroll,emailHandle,validEmail};
