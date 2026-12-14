const c = require('../lib/intake-server.cjs');
const kinds = ['Portfolio','Request','Service','IP','Academy','Careers','Industry'];
module.exports = async (req,res) => {
  const send=(status,message)=>c.send(res,status,{message});
  const ok=(data={})=>c.send(res,200,data);
  if(req.method!=='POST')return send(405,'POST required.');
  if(!c.sameOrigin(req))return send(403,'Request origin denied.');
  const cfg=c.config();
  if(!cfg)return send(503,'Member access is unavailable.');
  let b;
  try { b=c.body(req); } catch {return send(400,'Invalid request.');}
  const t=c.token(req);
  const rpc=(path,data)=>c.request(cfg,'/rest/v1/rpc/'+path,{method:'POST',data});
  try {
    if(b.action==='logout'){
      c.cookie(res,'',0);
      if(t)await c.request(cfg,'/auth/v1/logout?scope=local',{method:'POST',auth:true,token:t});
      return ok();
    }
    if(['activate','login'].includes(b.action)){
      const email=c.field(b.email,254,3).toLowerCase(), password=b.password;
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length>256||!password.length)
        return send(400,'Check your email and password.');
      if(!await c.rate(req,cfg,'login',8))return send(429,'Too many attempts. Try again later.');
      if(b.action==='activate'){
        if(password.length<12)return send(400,'Use at least 12 characters.');
        const allowed=await rpc('activation_allowed',{address:email});
        if(!allowed.ok)throw Error();
        if(allowed.data===true){
          const result=await c.request(cfg,'/auth/v1/signup',{method:'POST',auth:true,data:{email,password}});
          if(!result.ok && result.status!==422)return send(503,'Activation unavailable. Try again later.');
        }
        return ok({message:'If invited, check your email to confirm, then return here to sign in.'});
      }
      const r=await c.request(cfg,'/auth/v1/token?grant_type=password',{method:'POST',auth:true,data:{email,password}});
      if(!r.ok||!r.data?.user?.email_confirmed_at||!await c.access(cfg,r.data.access_token))
        return send(401,'Check your invitation, email confirmation and password.');
      c.cookie(res,r.data.access_token,Math.min(900,r.data.expires_in||900));
      return ok();
    }
    if(!await c.access(cfg,t))return send(401,'Sign in to continue.');
    const uid=JSON.parse(Buffer.from(t.split('.')[1],'base64url')).sub;
    if(!c.uuid.test(uid))throw Error();
    const db=async(path,method='GET',data,prefer)=>{
      const r=await c.request(cfg,'/rest/v1/'+path,{method,data,prefer});
      if(!r.ok)throw Object.assign(Error(),{status:r.status});
      return r.data;
    };
    if(b.action==='state'){
      const [me,admin]=await Promise.all([db('profiles?id=eq.'+uid),c.access(cfg,t,true)]);
      return ok({uid,profile:me[0],admin});
    }
    if(b.action==='profile'){
      const data={id:uid,name:c.field(b.name,80,2),headline:c.field(b.headline,120,3),skills:c.field(b.skills,240,2),bio:c.field(b.bio,800)};
      await db('profiles','POST',data,'resolution=merge-duplicates');
      return ok();
    }
    if(b.action==='browse'){
      const {view,owner,offset=0}=b;
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000||(owner&&!c.uuid.test(owner)))return send(400,'Invalid page.');
      const params=new URLSearchParams({order:'created_at.desc,id.desc',limit:'13',offset});
      let table='entries';
      if(view==='Network')table='profiles';
      else if(view==='Inbox'){
        table='proposals';
        params.set('order','activity_at.desc,id.desc');
        params.set('select','*,profiles(name),entries(title,owner,profiles(name)),replies(body,author,created_at)');
        params.set('replies.order','created_at.desc,id.desc');
        params.set('replies.limit','1');
      }else{
        params.set('select','*,profiles(name)');
        if(b.mine===true)params.set('owner','eq.'+uid);
        else if(owner)params.set('owner','eq.'+owner);
        else params.set('closed','eq.false');
        if(view==='Marketplace')params.set('kind','in.(Request,Service,IP)');
        else if(kinds.includes(view))params.set('kind','eq.'+view);
        else if(view!=='Home')return send(400,'Invalid section.');
      }
      if(view==='Marketplace' && b.category){
        if(!['Request','IP','Service'].includes(b.category))return send(400,'Unknown listing type.');
        params.set('kind','eq.'+b.category);
      }
      if(b.search && view!=='Inbox'){
        const term=c.field(b.search,64).replace(/[^\p{L}\p{N} -]/gu,' ').trim();
        if(!term)return send(400,'Search by keyword or name.');
        const columns=view==='Network'?['name','skills','headline','bio']:['title','details'];
        params.set('or','('+columns.map(k=>k+'.ilike.*'+term+'*').join(',')+')');
      }
      const rows=await db(table+'?'+params);
      return ok({rows:rows.slice(0,12),more:rows.length>12});
    }
    if(b.action==='publish'&&kinds.includes(b.kind)){
      const link=c.field(b.link,500);
      if(link && (!/^https:\/\//.test(link)||!URL.canParse(link)||new URL(link).username||new URL(link).password))return send(400,'Provide an HTTPS link without credentials.');
      await db('entries','POST',{kind:b.kind,title:c.field(b.title,120,4),details:c.field(b.details,1600,10),link});
      return ok();
    }
    if(!c.uuid.test(b.id))return send(400,'Invalid reference.');
    if(b.action==='thread'){
      const offset=b.offset??0;
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return send(400,'Invalid page.');
      const [proposal]=await db('proposals?select=*,profiles(name),entries(title,owner,profiles(name))&id=eq.'+b.id);
      if(!proposal)return send(404,'Conversation unavailable.');
      const rows=await db('replies?proposal=eq.'+b.id+'&order=created_at.desc,id.desc&limit=21&offset='+offset);
      return ok({proposal,rows:rows.slice(0,20).reverse(),more:rows.length>20});
    }
    if(b.action==='message'){
      await db('replies','POST',{proposal:b.id,body:c.field(b.message,1200,1)});
      return ok();
    }
    if(b.action==='person')return ok({profile:(await db('profiles?id=eq.'+b.id))[0]});
    if(b.action==='reply')await db('proposals','POST',{entry:b.id,message:c.field(b.message,1200,10)});
    else if(['close','reopen','remove','withdraw'].includes(b.action)){
      const target=(b.action==='withdraw'?'proposals':'entries')+'?id=eq.'+b.id;
      const patch=['close','reopen'].includes(b.action);
      const rows=await db(target,patch?'PATCH':'DELETE',patch?{closed:b.action==='close'}:undefined,'return=representation');
      if(!rows.length)return send(404,'Record unavailable.');
    }else return send(400,'Unknown action.');
    return ok();
  }catch(e){
    if(e.status===409)return send(409,'Already submitted. Check your inbox.');
    if(e.status===403)return send(403,'This action is unavailable.');
    if(e.status===400||e.message.startsWith('Invalid field'))return send(400,'Check the required fields and lengths.');
    return send(503,'Service unavailable. Please try again.');
  }
};
