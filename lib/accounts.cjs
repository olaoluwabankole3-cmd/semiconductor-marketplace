const {randomBytes,createHash}=require('node:crypto');
const c=require('./intake-server.cjs');
const suffix='@members.fusein.invalid';
const handle=/^[a-z][a-z0-9_]{2,23}$/;
const reserved=/^(admin|administrator|support|founder|moderator|fusein|security|help|root|staff|official)(_|\d|$)/;
const hash=s=>createHash('sha256').update(s).digest('hex');
const normalize=v=>typeof v==='string'?v.trim().toLowerCase():'';

async function accounts(req,res,cfg,b){
 const fail=(status,message)=>c.send(res,status,{message});
 const username=normalize(b.username||b.email);
 const {action,password}=b;
 const legacy=action==='login'&&username.includes('@')&&!username.endsWith(suffix);
 if(!legacy&&!handle.test(username))return fail(400,'Use 3–24 letters, digits or underscores, starting with a letter.');
 if(action==='register'&&reserved.test(username))return fail(409,'Choose another username.');
 if(typeof password!=='string'||!password.length||password.length>256)return fail(400,'Enter your password.');
 if(!legacy&&(password.length<12||Buffer.byteLength(password)>72||password.includes('\0')))return fail(400,'Use at least 12 characters and at most 72 UTF-8 bytes.');
 if(action==='register'&&b.accepted!==true)return fail(400,'Confirm the member visibility notice.');
 const previous=normalize(b.code).replace(/[ -]/g,'');
 if(action==='recover'&&!/^[a-f0-9]{40}$/.test(previous))return fail(400,'Enter your 40-character recovery code.');
 if(!await c.rate(req,cfg,action==='register'?'intake':'login',action==='register'?6:16))return fail(429,'Too many attempts. Please try again later.');
 const email=legacy?username:username+suffix;
 let recovery;
 if(action!=='login'){
   const secret=randomBytes(20).toString('hex');
   const result=await c.request(cfg,'/functions/v1/member-accounts',{method:'POST',data:{
     action,username,password,digest:hash(secret),previous:action==='recover'?hash(previous):undefined
   }});
   if(!result.ok||result.data?.ok!==true){
     if(result.status===409)return fail(409,'This username is unavailable. Choose another or sign in.');
     if(result.status===401)return fail(400,'Check your username and recovery code.');
     if(result.status===400)return fail(400,'Choose a different password.');
     return fail(503,'Account service unavailable. Try again shortly.');
   }
   recovery=secret.match(/.{5}/g).join('-');
 }
 // Preserve the new recovery code if the subsequent password grant is temporarily unavailable.
 try{
   const r=await c.request(cfg,'/auth/v1/token?grant_type=password',{method:'POST',auth:true,data:{email,password}});
   if(r.ok&&r.data?.user?.email_confirmed_at&&await c.access(cfg,r.data.access_token)){
     c.cookie(res,r.data.access_token,Math.min(legacy?900:3600,r.data.expires_in||900));
     return c.send(res,200,{ok:true,recovery,signedIn:true});
   }
 }catch(e){if(!recovery)throw e;}
 if(recovery)return c.send(res,200,{ok:true,recovery,signedIn:false});
 return fail(401,'Sign-in unsuccessful. Check your details or recover your account.');
}
module.exports={accounts,suffix};
