const {createHmac}=require("node:crypto");const {isIP}=require("node:net");
const roles=["early_user","founding_collaborator","investor","industry_partner"],statuses=["new","reviewing","contacted","closed"],focuses=["Student / learner","Chip design / verification","Hardware / engineering","Education / research","Recruitment / talent","Manufacturing / services","Software / product","Investment / strategy","Other"],pillars=["Network","Academy","Marketplace","Careers","Industry","Multiple / not sure"];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function config(){const u=process.env.FUSEIN_SUPABASE_URL||"",anon=process.env.FUSEIN_PUBLISHABLE_KEY||"",salt=process.env.FUSEIN_RATE_SECRET||"";if(!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(u)||!anon||salt.length<32)return null;return {u,anon,salt};}
function send(res,status,body){res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.status(status).json(body);}
function sameOrigin(req){const origin=req.headers.origin,host=req.headers.host;return typeof origin==="string"&&typeof host==="string"&&origin==="https://"+host&&req.headers["sec-fetch-site"]!=="cross-site";}
function body(req,limit=8192){if(String(req.headers["content-type"]||"").split(";")[0].trim().toLowerCase()!=="application/json")throw Error("Invalid content type.");let b=req.body;if(typeof b==="string"){if(Buffer.byteLength(b)>limit)throw Error("Request too large.");b=JSON.parse(b);}if(!b||typeof b!=="object"||Array.isArray(b)||Buffer.byteLength(JSON.stringify(b))>limit)throw Error("Invalid request.");return b;}
function field(v,max,min=0){if(typeof v!=="string")throw Error("Invalid field.");v=v.trim();if(v.length<min||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw Error("Invalid field length or characters.");return v;}
function validate(b){const name=field(b.name,100,2),email=field(b.email,254,3).toLowerCase(),company=field(b.company??"",120),message=field(b.message??"",500);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!roles.includes(b.role)||!focuses.includes(b.focus)||!pillars.includes(b.pillar)||b.consent!==true||b.website)throw Error("Check the required fields and consent.");return {name,email,company,message,role:b.role,focus:b.focus,pillar:b.pillar};}
async function request(c,path,{method="GET",data,token,auth=false,prefer,timeout=7000}={}){const headers={apikey:c.anon,"Content-Type":"application/json"};if(!auth) headers["x-fusein-server"]=c.salt;
if(!auth && !token) token=c.session;
if(token) headers.Authorization="Bearer "+token;if(prefer)headers.Prefer=prefer;const r=await fetch(c.u+path,{method,headers,redirect:"error",body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(timeout)});let result=null;try{result=await r.json();}catch{}
 const retry=r.headers?.get?.('retry-after');
 const retryAfter=retry && /^\d{1,5}$/.test(retry)?Number(retry):0;
 return {ok:r.ok,status:r.status,data:result,...(retryAfter>0&&retryAfter<=86400?{retryAfter}:{})};
}
function ipKey(req,c){const ip=String(req.headers["x-vercel-forwarded-for"]||"").split(",")[0].trim();if(!isIP(ip))throw Error("Client verification unavailable.");return createHmac("sha256",c.salt).update(ip).digest("hex");}
// gateway_rate is granted only to anon. Keep the member session for subsequent data calls.
async function rate(req,c,scope,limit,channel=''){let result=await request({...c,session:undefined},"/rest/v1/rpc/gateway_rate",{method:"POST",data:{p_key:ipKey(req,channel?{...c,salt:c.salt+'/channel/'+channel}:c),p_scope:scope,p_limit:limit}});if(!result.ok||typeof result.data!=="boolean")throw Error("Rate limit unavailable.");return result.data;}
// Count repeated attempts across IPs without storing a sign-in address.
async function identityRate(c,identity,action){
 const key=createHmac('sha256',c.salt).update('account/v1/'+action+'/'+identity.trim().toLowerCase()).digest('hex');
 const r=await request({...c,session:undefined},'/rest/v1/rpc/gateway_rate',{method:'POST',data:{p_key:key,p_scope:'login',p_limit:action==='rotate'?5:action==='recover'?8:20}});
 if(!r.ok||typeof r.data!=='boolean')throw Error('Rate limit unavailable.');
 return r.data;
}
function token(req){const m=String(req.headers.cookie||"").match(/(?:^|;\s*)__Host-fusein=([^;]+)/);return m&&/^[A-Za-z0-9_.-]{20,4096}$/.test(m[1])?m[1]:null;}
function cookie(res,value,max){res.setHeader("Set-Cookie","__Host-fusein="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+max);}
async function access(cfg,t,admin=false,timeout=7000){
 if(!t)return false;
 const r=await request(cfg,"/rest/v1/rpc/member_access",{method:"POST",data:{admin_only:admin},timeout,token:t});
 if(!r.ok && r.status!==401)throw Object.assign(Error("Access service unavailable"),{status:r.status});
 // A truncated/invalid RPC response is not a decision about the account.
 if(r.ok && typeof r.data!=="boolean")throw Object.assign(Error("Incomplete access check"),{status:502});
 if(r.ok && r.data===true){cfg.session=t;return true;}
 return false;
}
async function founder(req,c){return access(c,token(req),true);}
function isOpen(c){return !!c&&process.env.FUSEIN_INTAKE_OPEN==="true"&&process.env.FUSEIN_PRIVACY_APPROVED==="true";}
module.exports={identityRate,access,roles,statuses,uuid,config,send,sameOrigin,body,field,validate,request,rate,token,cookie,founder,isOpen};
