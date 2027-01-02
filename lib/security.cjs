'use strict';
const {createHash,randomBytes}=require('node:crypto');
const c=require('./intake-server.cjs');

// SHA-1 is used only as the Pwned Passwords range index. Never store or log it.
async function passwordIssue(password,identifier=''){
 const simple=password.normalize('NFKC').trim().toLowerCase();
 if(simple.length<12 || simple===identifier || Buffer.byteLength(password)>72 || password.includes('\0') ||
    /^(.{1,6})\1+$/su.test(simple) || /^(?:password|qwerty|letmein|1234567890|sagenetwork)[0-9!@#$%._-]*$/.test(simple))
   return 'Choose a less predictable password. Try several unrelated words (12 characters minimum, 72 bytes maximum).';
 const digest=createHash('sha1').update(password).digest('hex').toUpperCase();
 let body='';
 for(let attempt=0;attempt<2;attempt++){
   const r=await fetch('https://api.pwnedpasswords.com/range/'+digest.slice(0,5),{
     headers:{'Add-Padding':'true','User-Agent':'SAGE-Account-Security'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(4000)
   }).catch(()=>null);
   if(!r)continue;
   if(!r.ok){
     await r.body?.cancel().catch(()=>{});
     if([502,503,504].includes(r.status))continue;
     break;
   }
   body=await r.text().catch(()=>'');
   if(body)break;
 }
 const lines=body.trim().split(/\r?\n/);
 if(!lines.every(line=>/^[0-9A-F]{35}:\d+$/i.test(line)))throw Error('Password screening unavailable');
 return lines.some(line=>line.slice(0,35).toUpperCase()===digest.slice(5)&&Number(line.slice(36))>0)
   ? 'This password has appeared in a known data breach. Choose a unique password.' : '';
}

async function replaceCode(req,res,cfg,uid,password,proof={}){
 const fail=(status,message)=>c.send(res,status,{message});
 if(typeof password!=='string'||password.length<12||Buffer.byteLength(password)>72||password.includes('\0'))
   return fail(400,'Enter your current member password.');
 // Rate RPC accepts only the anonymous gateway. Identity comes from validated member access.
 const gateway={...cfg,session:undefined};
 if(!await c.rate(req,gateway,'login',8,'rotate')||!await c.identityRate(gateway,uid,'rotate'))
   return fail(429,'Too many attempts. Please wait before trying again.');
 const current=await c.request(cfg,'/auth/v1/user',{auth:true,token:cfg.session});
 if(!current.ok||current.data?.id!==uid||!current.data.email?.endsWith('@members.fusein.invalid'))
   return fail(403,'This option is only available to member accounts with private recovery codes.');
 const grant=await c.request(cfg,'/auth/v1/token?grant_type=password',{auth:true,method:'POST',data:{email:current.data.email,password}});
 if(!grant.ok||grant.data?.user?.id!==uid||!grant.data.access_token)
   return fail(grant.status===400?400:503,grant.status===400?'Check your current password.':'Could not confirm your password. Try again later.');
 const secret=randomBytes(20).toString('hex');
 const fresh=await require('./mfa.cjs').freshToken(req,cfg,grant.data,proof);
 const result=await c.request(cfg,'/rest/v1/rpc/sage_replace_recovery',{token:fresh,method:'POST',data:{proof:createHash('sha256').update(secret).digest('hex')}});
 if(!result.ok||result.data!==true)return fail(409,'Unable to confirm the replacement. Sign in again with your password and retry.');
 c.cookie(res,fresh,Math.min(3600,grant.data.expires_in||900));
 return c.send(res,200,{signedIn:true,recovery:secret.match(/.{5}/g).join('-')});
}
module.exports={passwordIssue,replaceCode};
