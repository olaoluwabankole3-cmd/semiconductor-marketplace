const {randomBytes,createHash}=require('node:crypto');
const c=require('./intake-server.cjs');
const mail=require('./mailbox.cjs');
const suffix='@members.fusein.invalid';
const handle=/^[a-z][a-z0-9_]{2,23}$/;
const reserved=/^(admin|administrator|support|founder|moderator|fusein|sage|security|help|root|staff|official)(_|\d|$)/;
const hash=s=>createHash('sha256').update(s).digest('hex');
const normalize=v=>typeof v==='string'?v.trim().toLowerCase():'';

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
 if(action==='register'||action==='recover'){
   const simple=password.normalize('NFKC').trim().toLowerCase();
   if(simple===identifier||simple.length<12||/^(.{1,6})\1+$/su.test(simple)||/^(?:password|qwerty|letmein|1234567890|sagenetwork)[0-9!@#$%._-]*$/.test(simple))
     return fail(400,'Choose a less predictable password. Try several unrelated words.');
 }
 if(action==='register'&&b.accepted!==true)return fail(400,'Confirm the member visibility notice.');
 const previous=normalize(b.code).replace(/[ -]/g,'');
 if(action==='recover'&&!verifying&&!/^[a-f0-9]{40}$/.test(previous))return fail(400,'Enter your 40-character recovery code.');
 if(!await c.rate(req,cfg,action==='register'?'intake':'login',action==='register'?6:16))return fail(429,'Too many attempts. Please try again later.');
 if((action!=='register'||verifying)&&!await c.identityRate(cfg,identifier,action))return fail(429,'Too many attempts. Please try again later.');
 let legacy=false;
 if(byEmail){
   const check=await c.request(cfg,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address:identifier}});
   if(!check.ok||typeof check.data!=='boolean')return fail(503,'Account service unavailable. Try again shortly.');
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
     action,username,password,digest:hash(secret),previous:action==='recover'?(proof||hash(previous)):undefined
   }});
   if(!result.ok||result.data?.ok!==true){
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
 try{
   const r=await c.request(cfg,'/auth/v1/token?grant_type=password',{method:'POST',auth:true,data:{email,password}});
   if(r.ok&&r.data?.user?.email_confirmed_at&&await c.access(cfg,r.data.access_token)){
     c.cookie(res,r.data.access_token,Math.min(legacy?900:3600,r.data.expires_in||900));
     return c.send(res,200,{ok:true,recovery,...(verifying&&action==='register'?{mailboxVerified}:{}),signedIn:true});
   }
 }catch(e){if(!recovery)throw e;}
 if(recovery)return c.send(res,200,{ok:true,recovery,...(verifying&&action==='register'?{mailboxVerified}:{}),signedIn:false});
 return fail(401,'Sign-in unsuccessful. Check your details or recover your account.');
}
module.exports={accounts,suffix};
