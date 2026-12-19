// Called only by the Vercel backend. Never return admin credentials or session data.
const base=Deno.env.get('SUPABASE_URL');
const admin=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const anon=Deno.env.get('SUPABASE_ANON_KEY');
const respond=(status)=>Response.json({ok:status===200},{status,headers:{'Cache-Control':'no-store'}});
async function request(path,body,method='POST',gateway=null){
 const key=gateway?anon:admin;
 const headers={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};
 if(gateway)headers['x-fusein-server']=gateway;
 return fetch(base+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(5000),redirect:'error'});
}
Deno.serve(async req=>{
 try{
  const gateway=req.headers.get('x-fusein-server');
  if(req.method!=='POST'||!gateway||gateway.length<32||gateway.length>128)return respond(403);
  const check=await request('/rest/v1/rpc/fusein_gateway_ok',{},'POST',gateway);
  if(!check.ok||await check.json()!==true)return respond(403);
  const {action,username,password,previous,digest,invitation}=await req.json();
  if(!['register','recover'].includes(action)||typeof username!=='string'||!/^[a-z][a-z0-9_]{2,23}$/.test(username)
    ||typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72
    ||!/^[a-f0-9]{64}$/.test(digest))return respond(400);
  const nonce=crypto.randomUUID();
  const op=async(operation,account_id=null,hash=digest)=>{
    const r=await request('/rest/v1/rpc/fusein_handle_op',{op:operation,username,account_id,digest:hash,nonce});
    if(!r.ok)throw Error('Account service unavailable');
    return r.json();
  };
  if(action==='register'){
   if(invitation!==undefined){
    if(!/^[a-f0-9]{64}$/.test(invitation))return respond(403);
    const valid=await request('/rest/v1/rpc/sage_invite_available',{proof:invitation});
    if(!valid.ok)return respond(503);
    if(await valid.json()!==true)return respond(403);
   }
   const created=await request('/auth/v1/admin/users',{email:username+'@members.fusein.invalid',password,
    email_confirm:true,app_metadata:{fusein_kind:'handle',sage_invite:invitation}});
   if(!created.ok)return respond(created.status===422?409:503);
   const {id}=await created.json();
   if(!id||await op('bind',id)!==id)return respond(503);
   return respond(200);
  }
  if(!/^[a-f0-9]{64}$/.test(previous))return respond(400);
  const id=await op('claim',null,previous);
  if(!id)return respond(401);
  const reset=await request('/auth/v1/admin/users/'+encodeURIComponent(id),{password},'PUT');
  if(!reset.ok){await op('release',id);return respond(reset.status===422?400:503);}
  return respond(await op('finish',id)===id?200:503);
 }catch{return respond(503);}
});
