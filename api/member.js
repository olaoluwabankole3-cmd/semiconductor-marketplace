const c = require('../lib/intake-server.cjs');
const feed=require('../lib/feed.cjs');
const inbox=require('../lib/inbox.cjs');
const opportunities=require('../lib/opportunities.cjs');
const market=require('../lib/market.cjs');
const google=require('../lib/google-auth.cjs');
const mfa=require('../lib/mfa.cjs');
const kinds = ['Post','Portfolio','Request','Service','IP','Academy','Careers','Industry'];
module.exports = async (req,res) => {
  const send=(status,message)=>c.send(res,status,{message});
  const ok=(data={})=>c.send(res,200,data);
  if(req.method!=='POST')return send(405,'POST required.');
  if(!c.sameOrigin(req))return send(403,'Request origin denied.');
  const cfg=c.config();
  if(!cfg)return send(503,'Member access is unavailable.');
  let b;
  try { b=c.body(req,150000);if(b.action!=='publish'&&!(b.action==='project'&&b.file))c.body(req,42000); } catch {return send(400,'Invalid request.');}
  const handover=process.env.SAGE_HANDOVER==='true';
  const cohort=process.env.SAGE_COHORT==='true';
  const privateCircuits=cohort||process.env.SAGE_PRIVATE_CIRCUITS==='true';
  const t=c.token(req);
  const rpc=(path,data)=>c.request(cfg,'/rest/v1/rpc/'+path,{method:'POST',data});
  try {
    if(mfa.enabled(cfg)&&['mfaLogin','mfaPending','mfaCancel'].includes(b.action))
      return await mfa.login(req,res,cfg,b);
    if(b.action==='googleStart')return await google.start(req,res,cfg,b);
    if(b.action==='logout'){
      c.cookie(res,'',0);
      if(mfa.enabled(cfg))mfa.append(res,mfa.clear());
      if(!t)return ok();
      // Retrying local revocation is safe. Never replay a registration or password change.
      for(let attempt=0;attempt<2;attempt++){
        const result=await c.request(cfg,'/auth/v1/logout?scope=local',{
          method:'POST',auth:true,token:t,timeout:4000
        }).catch(()=>null);
        if(result?.ok)return ok();
        if(result && ![502,503,504].includes(result.status))break;
      }
      return c.send(res,503,{localSignOut:true,message:'Signed out in this browser. Could not confirm session revocation. Use Sign out everywhere after signing back in.'});
    }
    if(['register','recover','login','sendCode'].includes(b.action))return await require('../lib/accounts.cjs').accounts(req,res,cfg,b);
    if(b.action==='activate'){
      const email=c.field(b.email,254,3).toLowerCase(), password=b.password;
      if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length>256||!password.length)
        return send(400,'Check your email and password.');
      if(!await c.rate(req,cfg,'login',8))return send(429,'Too many attempts. Try again later.');
      if(password.length<12)return send(400,'Use at least 12 characters.');
        const issue=await require('../lib/security.cjs').passwordIssue(password,email);
        if(issue)return send(400,issue);
        const allowed=await rpc('activation_allowed',{address:email});
        if(!allowed.ok)throw Error();
        if(allowed.data===true){
          const result=await c.request(cfg,'/auth/v1/signup',{method:'POST',auth:true,data:{email,password}});
          if(!result.ok && result.status!==422)return send(503,'Activation unavailable. Try again later.');
        }
        return ok({message:'If invited, check your email to confirm, then return here to sign in.'});
    }
    if(!await c.access(cfg,t))return c.send(res,401,{message:'Sign in to continue.',...(cohort?{cohort:true}:{}),emailCodes:require('../lib/mailbox.cjs').enabled(),...(google.enabled(req)?{googleAuth:true}:{})});
    const claims=JSON.parse(Buffer.from(t.split('.')[1],'base64url'));
    const uid=claims.sub;
    if(!c.uuid.test(uid))throw Error();
    if(mfa.enabled(cfg)&&['mfaStatus','mfaEnroll','mfaConfirm','mfaRemove'].includes(b.action))
      return await mfa.manage(req,res,cfg,b,uid);
    const db=async(path,method='GET',data,prefer)=>{
      const r=await c.request(cfg,'/rest/v1/'+path,{method,data,prefer});
      if(!r.ok)throw Object.assign(Error(),{status:r.status});
      return r.data;
    };
    function website(v,required=false){
      const link=c.field(v??'',500,required?8:0);
      if(!link)return '';
      if(!link.startsWith('https://')||!URL.canParse(link)||new URL(link).username||new URL(link).password)throw Error('Invalid field');
      return link;
    }
    if(b.action==='engage')return await require('../lib/engagement.cjs').engage(req,cfg,b,db,send,ok);
    if(b.action==='editorial')return await require('../lib/editorial.cjs').handle(req,res,cfg,b,false);
    if(b.action==='library'){
      if(!['nand','hdl','cocotb','openroad','chips','semi','riscv','arm','synopsys'].includes(b.id))return send(400,'Unknown resource.');
      if(b.status==='Remove')await db('reading_list?member=eq.'+uid+'&resource=eq.'+b.id,'DELETE');
      else if(['Saved','In progress','Done'].includes(b.status))
        await db('reading_list','POST',{resource:b.id,member:uid,status:b.status},'resolution=merge-duplicates');
      else return send(400,'Invalid progress.');
      return ok();
    }
    if(b.action==='inboxStatus'){
      if(b.peer!=null&&!c.uuid.test(b.peer))return send(400,'Invalid member.');
      const state=await db('rpc/sage_inbox_status','POST',{peer:b.peer||null,subscribe:false});
      return ok({...state,...(b.connect===true?{connection:inbox.connection(cfg,uid)}:{})});
    }
    if(b.action==='plan'){
      if(!['state','start','cancel','resume','report','interest','withdraw'].includes(b.op)||
         (b.op==='start'&&b.confirm!==true))return send(400,'Choose a plan action.');
      if(b.op!=='state'&&!await c.rate(req,cfg,'intake',20,'team-'+(b.op==='report'?'report':'change')+'-'+uid))
        return send(429,'Too many trial requests. Please try again later.');
      const result=await db('rpc/sage_team_plan','POST',{op:b.op});
      return result?ok(result):send(403,'Check your company review and trial status in Plans & access.');
    }
    if(b.action==='intelligence')return await require('../lib/intelligence.cjs').handle(b,db,uid,c,ok,send);
    if(b.action==='organization')return await require('../lib/organizations.cjs').handle(b,db,c,req,cfg,ok,send);
    if(b.action==='design')return await require('../lib/collaboration.cjs').handle(b,db,c,req,cfg,ok,send);
    const privateProject=(op,payload)=>db('rpc/sage_cohort','POST',{op,payload});
    if(privateCircuits&&b.action==='projectAccess'){
      if(!c.uuid.test(b.id)||!['access','add','revoke'].includes(b.op)||
         (b.op!=='access'&&!c.uuid.test(b.peer)))return send(400,'Choose a project and reviewer.');
      const result=await privateProject(b.op,{id:b.id,peer:b.peer});
      return result?ok(result):send(403,'Project access unavailable.');
    }
    if(privateCircuits&&['passport','explorer'].includes(b.action)){
      const passport=b.action==='passport',skip=b.skip??0,key=b.key??'';
      const logic=require('../app/logic.js');
      if(!Number.isSafeInteger(skip)||skip<0||skip>12000||(passport&&!c.uuid.test(b.id))||
         (key!==''&&!logic.missions.some(x=>x.key===key)))return send(400,'Invalid project search.');
      const rows=await privateProject('list',{id:passport?b.id:null,key,skip});
      const items=rows.slice(0,12).filter(row=>passport||logic.inspect(row));
      return ok({items,more:rows.length>12,progress:require('../lib/arena.cjs').progress(items)});
    }
    if(b.action==='explorer')return await require('../lib/explorer.cjs').browse(b,db,ok,send);
    if(b.action==='reputation')return await require('../lib/reputation.cjs').handle(b,db,c,req,cfg,ok,send);
    if(b.action==='arena')return await require('../lib/arena.cjs').arena(b,db,uid,c,req,cfg,ok,send);
    if(b.action==='publishLogic'){
      const record=require('../app/logic.js').record(b.key,b.gates);
      if(!record)return send(400,'Test every input combination before publishing.');
      const details=c.field(b.details,500,10);
      if(!await c.rate(req,cfg,'login',8,'logic-publish'))return send(429,'Wait before publishing another circuit.');
      if(privateCircuits)return ok(await privateProject('create',{...record,details,projectName:b.projectName?c.field(b.projectName,72,3):null}));
      await db('entries','POST',{...record,details});
      return ok();
    }
    if(b.action==='passport'){
      if(!c.uuid.test(b.id)||!Number.isSafeInteger(b.skip)||b.skip<0||b.skip>12000)return send(400,'Invalid passport.');
      const query=new URLSearchParams({select:'id,owner,kind,title,details,snippet,created_at,profiles!entries_owner_fkey(name)',owner:'eq.'+b.id,
        kind:'eq.Portfolio',closed:'eq.false',review_hold:'eq.false',snippet:'like.SAGE/1 *',order:'created_at.desc,id.desc',limit:13,offset:b.skip});
      const [names,rows,progress]=await Promise.all([db('profiles?select=name&id=eq.'+b.id),db('entries?'+query),require('../lib/arena.cjs').portfolio(db,b.id)]);
      return ok({name:names[0]?.name,items:rows.slice(0,12).filter(require('../app/logic.js').inspect),more:rows.length>12,progress});
    }
    if(b.action==='storyThreads'){
      if(!Array.isArray(b.links)||!b.links.length||b.links.length>28||b.links.some(v=>typeof v!=='string'||v.length>500||!v.startsWith('https://')))
        return send(400,'Invalid news links.');
      return ok({items:await db('rpc/sage_story_threads','POST',{links:b.links})});
    }
    if(b.action==='updates')return ok(await db('rpc/sage_center','POST',{detailed:b.summary!==true}));
    if(b.action==='seen'){
      if(typeof b.asof!=='string'||!Number.isFinite(Date.parse(b.asof)))return send(400,'Invalid time.');
      await db('rpc/see_activity','POST',{until_at:b.asof});return ok();
    }
    if(['enrollMailbox','confirmMailbox'].includes(b.action))return await require('../lib/accounts.cjs').enroll(req,res,cfg,uid,b);
    if(b.action==='replaceCode')return await require('../lib/security.cjs').replaceCode(req,res,cfg,uid,b.password,b);
    if(b.action==='logoutAll'){
      const result=await c.request(cfg,'/auth/v1/logout?scope=global',{method:'POST',auth:true,token:t});
      if(!result.ok)return send(503,'Could not verify sign-out across devices. Please retry.');
      c.cookie(res,'',0);
      return ok();
    }
    if(b.action==='reportEntry'){
      if(!c.uuid.test(b.id))return send(400,'Invalid item.');
      const reason=c.field(b.message,1000,5);
      if(!await c.rate(req,cfg,'login',12,'entry-report'))return send(429,'Too many reports. Try again later.');
      const result=await db('rpc/sage_report_entry','POST',{target:b.id,reason});
      return result===true?ok():send(400,'This item cannot be reported.');
    }
    if(b.action==='requests'){
      const [items,mail]=await Promise.all([
        db('member_requests?owner=eq.'+uid+'&order=created_at.desc&limit=20'),
        require('../lib/mailbox.cjs').enabled()?db('rpc/sage_member_mail','POST',{op:'status',alias_key:null,proof:null}).catch(()=>null):null
      ]);
      return ok({items,mailStatus:mail?.status});
    }
    if(b.action==='request'){
      await db('member_requests','POST',{topic:c.field(b.topic,40,2),message:c.field(b.message,1000,5)});
      return ok();
    }
    if(b.action==='company'){
      const company={id:uid,name:c.field(b.name,100,2),specialty:c.field(b.specialty,140,2),website:website(b.website,true),description:c.field(b.description,1200,10)};
      await db('companies','POST',company,'resolution=merge-duplicates');
      return ok();
    }
    if(b.action==='study'){
      const payload=require('../lib/study.cjs').input(b);
      if(!payload)return send(400,'Check your study choices and consent.');
      const result=await db('rpc/sage_study','POST',{op:b.op,payload});
      return result?ok(result):send(409,'Study unavailable. Enrollment may be closed or the link may have changed. Your SAGE account is unaffected.');
    }
    if(b.action==='setup'){
      if(!['read','discard','draft','finish','handle'].includes(b.op))return send(400,'Choose a setup step.');
      if(b.op==='handle'&&!c.uuid.test(b.id))return send(400,'Invalid profile.');
      try{
        const payload=b.op==='handle'?{id:b.id}:['draft','finish'].includes(b.op)?require('../lib/member-setup.cjs').clean(b.details||{},b.op==='finish'):{};
        const result=await db('rpc/sage_member_setup','POST',{op:b.op,payload});
        return ok(result||{});
      }catch(err){
        if(err.setup)return send(400,err.message);
        if(err.status===409)return send(409,'That profile username is taken. Go back and choose another.');
        throw err;
      }
    }
    if(b.action==='state'){
      const [company,me,admin,study]=await Promise.all([db("companies?id=eq."+uid),db('profiles?id=eq.'+uid),c.access(cfg,t,true),db('rpc/sage_study','POST',{op:'state',payload:{}}).catch(()=>null)]);
      const oauth=claims.amr?.some(method=>method.method==='oauth');
      const protectedSignIn=claims.aal==='aal2';
      return ok({uid,...(mfa.enabled(cfg)&&(!oauth||protectedSignIn)?{mfaAvailable:true,mfaVerified:protectedSignIn}:{}),...(handover?{handover:true}:{}),...(privateCircuits?{privateCircuits:true}:{}),...(cohort?{cohort:true}:{}),...(oauth?{googleAccount:true}:{}),company:company[0],profile:me[0],admin,study});
    }
    const projectFields=()=>({
      contribution:c.field(b.contribution??'',140),tooling:c.field(b.tooling??'',180),outcome:c.field(b.outcome??'',400)
    });
    if(b.action==='historySave'||b.action==='historyDelete'){
      if((b.id||b.action==='historyDelete')&&!c.uuid.test(b.id))return send(400,'Invalid record.');
      const path='profile_history?id=eq.'+b.id+'&member=eq.'+uid;
      if(b.action==='historyDelete'){
        const removed=await db(path,'DELETE',undefined,'return=representation');
        return removed.length?ok():send(404,'Record unavailable.');
      }
      const year=new Date().getUTCFullYear();
      const started=Number(b.started),ended=b.ended?Number(b.ended):null;
      if(!Number.isInteger(started)||started<1900||started>year||
        (ended!==null&&(!Number.isInteger(ended)||ended<started||ended>year)))
        return send(400,'Check your start and end years. Leave the end year blank if ongoing.');
      const record={position:c.field(b.position,100,2),organization:c.field(b.organization,120,2),started,ended,
        description:c.field(b.description??'',600),evidence:website(b.evidence)};
      if(b.id){
        const updated=await db(path,'PATCH',record,'return=representation');
        if(!updated.length)return send(404,'Record unavailable.');
      }else{
        if(!['Experience','Education'].includes(b.category))return send(400,'Unknown record type.');
        await db('profile_history','POST',{...record,category:b.category});
      }
      return ok();
    }
    if(b.action==='projectEdit'){
      if(!c.uuid.test(b.id))return send(400,'Invalid project.');
      const fields=projectFields();
      const changed=await db('rpc/edit_portfolio','POST',{project:b.id,heading:c.field(b.title,120,4),summary:c.field(b.details,1600,10),
        role_text:fields.contribution,tools_text:fields.tooling,result_text:fields.outcome,resource:website(b.link),code_text:c.field(b.snippet??'',3000)});
      return changed?ok():send(404,'Project unavailable.');
    }
    if(b.action==='profile'){
      const data={id:uid,goal:b.goal||'Explore'};
      // Onboarding sends only the required fields. Omit absent optional columns
      // so inserts use defaults and retries cannot clear existing profile details.
      for(const [key,label,min,max] of [
        ['name','Display name',2,80],['headline','Headline',3,120],['skills','Skills or interests',2,240],
        ['discipline','Specialization',0,64],['bio','Bio',0,800],['location','Location',0,100],['availability','Availability',0,80]
      ]){
        if(!min&&b[key]===undefined)continue;
        try{data[key]=c.field(b[key],max,min);}
        catch{return send(400,label+' must contain '+(min?min+'–':'at most ')+max+' characters.');}
      }
      if(b.website!==undefined){
        try{data.website=website(b.website);}
        catch{return send(400,'Use a valid HTTPS website address without login details or leave it blank.');}
      }
      if(b.cover!==undefined){
        if(!['wafer','die','engineering','fabrication','city'].includes(b.cover))return send(400,'Unknown cover.');
        data.cover=b.cover;
      }
      if(b.photo!==undefined){
        if(typeof b.photo!=='string'||b.photo.length>32768||(b.photo&&!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(b.photo)))return send(400,'Invalid profile image.');
        data.photo=b.photo;
      }
      await db('profiles','POST',data,'resolution=merge-duplicates');
      return ok();
    }
    if(b.action==='browse'){
      const {view,owner,offset=0}=b;
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000||(owner&&!c.uuid.test(owner)))return send(400,'Invalid page.');
      if(view==='Inbox'&&b.compare===true){
        const [comparison,counts]=await Promise.all([market.compare(db,b,uid,offset),db('rpc/sage_center','POST',{detailed:false})]);
        return ok({...comparison,counts});
      }
      if(view==='Inbox'&&b.direct===true){
        const [rows,counts]=await Promise.all([db('rpc/sage_direct','POST',{mode:'list',peer:null,content:null,skip_rows:offset}),db('rpc/sage_center','POST',{detailed:false})]);
        return ok({rows:rows.slice(0,12),more:rows.length>12,counts});
      }
      const params=new URLSearchParams({order:'created_at.desc,id.desc',limit:'13',offset});
      let table='entries';
      if(view==='Network'){
        table='profiles';
        if(b.discipline){
          const specialty=c.field(b.discipline,64,2);
          if(!/^[a-zA-Z0-9 &/+-]+$/.test(specialty))return send(400,'Unknown specialization.');
          params.set('discipline','eq.'+specialty);
        }
        params.set('select','*,follows!follows_target_fkey(target)');
      }
      else if(view==='Companies')table='companies';
      else if(view==='Inbox'){
        table='proposals';
        params.set('order','activity_at.desc,id.desc');
        if(b.entryId){
          if(!c.uuid.test(b.entryId))return send(400,'Invalid listing.');
          params.set('entry','eq.'+b.entryId);
        }
        if(b.projects===true){
          params.set('chosen','eq.true');
          if(b.turn==='review')params.set('pending_review','eq.true');
          if(b.turn==='delivery'){params.set('pending_review','eq.false');params.set('stage','eq.In progress');}
          if(b.turn==='complete')params.set('stage','eq.Completed');
        }
        params.set('select','*,profiles!proposals_sender_fkey(name),entries!proposals_entry_fkey(title,owner,kind,closed,assigned,profiles!entries_owner_fkey(name)),receipts(seen),replies(body,author,created_at)');
        if(b.stage){
          if(!['New','Shortlisted','In progress','Completed','Declined'].includes(b.stage))return send(400,'Unknown stage.');
          params.set('stage','eq.'+b.stage);
        }
        params.set('replies.order','created_at.desc,id.desc');
        params.set('replies.limit','1');
      }else{
        if(b.entryId){
          if(!c.uuid.test(b.entryId))return send(400,'Invalid post.');
          params.set('id','eq.'+b.entryId);
        }
        const following=b.following===true&&view==='Home';
        params.set('liked.member','eq.'+uid);
        params.set('select','id,owner,kind,title,details,track_type,track_mode,track_place,track_note,market_area,guide_price,price_unit,lead_days,deliverables,license_terms,company,closed,review_hold,link,contribution,tooling,outcome,illustration,alt_text,snippet,repost_of,created_at,assigned,lesson_count,course_progress(done),proposals(id,chosen,stage),appreciations(count),liked:appreciations(member,reaction),discussion(count),profiles!entries_owner_fkey'+(following?'!inner':'')+'(name,photo,follows!follows_target_fkey'+(following?'!inner':'')+'(target)),companies!entries_company_fkey(name,reviewed_at),tracking'+(view==='Saved'?'!inner':'')+'(status)');
        if(view==='Home'){
          params.set('select',params.get('select')+',sage_share_stats,preview:discussion(body,profiles(name))');
          params.set('preview.order','created_at.desc,id.desc');
          params.set('preview.limit','1');
        }
        if(b.companyId){
          if(!c.uuid.test(b.companyId))return send(400,'Unknown company.');
          params.set('company','eq.'+b.companyId);
        }
        if(b.mine===true)params.set('owner','eq.'+uid);
        else if(owner)params.set('owner','eq.'+owner);
        else if(view!=='Saved')params.set('closed','eq.false');
        if(view==='Marketplace')params.set('kind','in.(Request,Service,IP)');
        else if(kinds.includes(view))params.set('kind','eq.'+view);
        else if(!['Home','Saved'].includes(view))return send(400,'Invalid section.');
      }
      if(view==='Industry'&&b.specialty){
        const term=c.field(b.specialty,32,2);
        if(!['Fabrication','Packaging','Testing','Design','Equipment'].includes(term))return send(400,'Invalid specialty.');
        params.set('and','(or(title.ilike.*'+term+'*,details.ilike.*'+term+'*))');
      }
      opportunities.filter(params,b,uid);
      if(view==='Marketplace')market.filter(params,b);
      if(b.search && view!=='Inbox'){
        const term=c.field(b.search,64).replace(/[^\p{L}\p{N} -]/gu,' ').trim();
        if(!term)return send(400,'Search by keyword or name.');
        const columns=opportunities.supports(view)?['title','details','track_place','track_note','track_type','track_mode']:view==='Network'?['name','skills','headline','bio','location','availability','discipline']:view==='Companies'?['name','specialty','description']:view==='Marketplace'?['title','details','market_area','deliverables','license_terms']:['title','details'];
        params.set('or','('+columns.map(k=>k+'.ilike.*'+term+'*').join(',')+')');
      }
      // Load only ranked IDs here. The existing member query still enforces RLS for each post.
      const personalized=view==='Home'&&(b.personalized===true||b.explore===true)&&!b.mine&&!b.following&&!b.entryId&&!b.companyId&&!b.search&&!owner;
      // Ranking determines the entry query, but counts and recommendations can start immediately.
      const loadEntries=async()=>{
        let matches=null;
        if(personalized){
          try{matches=await db('rpc/sage_discover','POST',{skip_rows:offset});}
          catch(error){if(error.status===401||error.status===403)throw error;}
          if(matches?.page?.length){
            params.set('id','in.('+matches.page.map(r=>r.id).join(',')+')');
            params.set('offset','0');
          }
        }
        // An unavailable embedded relationship should not take the feed offline.
        const entries=(matches?.page?.length===0||view==='Home'&&(b.news||b.explore)?Promise.resolve([]):db(table+'?'+params)).catch(error=>{
          if(error.status!==400||!params.has('preview.limit'))throw error;
          params.delete('preview.limit');
          params.delete('preview.order');
          params.set('select',params.get('select').replace(',preview:discussion(body,profiles(name))',''));
          return db(table+'?'+params);
        });
        return {rows:await entries,matches};
      };
      const history=view==='Portfolio'&&owner?db('profile_history?member=eq.'+owner+'&order=started.desc,id.asc'):null;
      const [{rows,matches},counts,suggestions,background]=await Promise.all([loadEntries(),db('rpc/sage_center','POST',{detailed:false}),view==='Home'&&!offset&&!b.news&&!b.search&&!b.following&&!b.mine&&!b.entryId&&!b.companyId&&!b.latest?db('rpc/member_spotlight','POST',{}).catch(()=>null):null,history]);
      const spotlight=matches?{...suggestions,keywords:matches.keywords,people:matches.people,picks:matches.picks,following:matches.following}:personalized?{firms:suggestions?.firms,fallback:true}:suggestions;
      if(matches?.page){
        const rank=new Map(matches.page.map((item,i)=>[item.id,{i,reason:item.reason}]));
        rows.sort((a,b)=>rank.get(a.id).i-rank.get(b.id).i);
        for(const row of rows)row.reason=rank.get(row.id).reason;
      }
      if(table==='entries')await feed.attach(rows,'repost_of','entries','title,details,closed,profiles!entries_owner_fkey(name),companies!entries_company_fkey(name)',db);
      return ok({counts,spotlight,background,rows:rows.slice(0,12),more:rows.length>12});
    }
    if(b.action==='publish'&&kinds.includes(b.kind)){
      const link=c.field(b.link,500);
      if(link && (!/^https:\/\//.test(link)||!URL.canParse(link)||new URL(link).username||new URL(link).password))return send(400,'Provide an HTTPS link without credentials.');
      if(privateCircuits&&!cohort&&b.kind==='Portfolio'&&String(b.snippet||'').trimStart().startsWith('SAGE/1 '))return send(400,'Save circuits privately through Missions.');
      if(cohort&&b.kind==='Portfolio'){
        return ok(await privateProject('create',{...projectFields(),title:c.field(b.title,120,4),
          details:c.field(b.details,1600,10),snippet:c.field(b.snippet??'',3000),link}));
      }
      const lessons=b.kind==='Academy'&&b.lessons?c.field(b.lessons,16000).split(/^---[ \t]*\r?$/m).map(v=>v.trim()):[];
      if(lessons.length>10||lessons.some(v=>v.length<15||v.length>4000))return send(400,'Use up to ten lessons, each 15–4,000 characters.');
      const media=['Post','Portfolio'].includes(b.kind)?feed.media(b):{};
      if(media.illustration&&!await c.rate(req,cfg,'login',8,'post-media'))return send(429,'Please wait before uploading another image.');
      await db('entries','POST',{...opportunities.attributes(b.kind,b),...market.terms(b),...media,...(b.kind==='Portfolio'?projectFields():{}),lessons,kind:b.kind,company:b.kind!=='Portfolio'&&b.company==='yes'?uid:null,title:c.field(b.title,120,4),details:c.field(b.details,1600,10),link});
      return ok();
    }
    if(!c.uuid.test(b.id))return send(400,'Invalid reference.');
    if(b.action==='repost'){
      const note=c.field(b.message??'',600);
      await db('entries','POST',{kind:'Post',title:'Reposted a discussion',details:note.length>=10?note:[note,'Shared with the SAGE community.'].filter(Boolean).join('\n'),repost_of:b.id});
      return ok();
    }
    if(b.action==='react'){
      if(!['Like','Insightful','Helpful','Celebrate'].includes(b.reaction))return send(400,'Select a reaction.');
      if(b.replace===true)await db('appreciations?entry=eq.'+b.id+'&member=eq.'+uid,'PATCH',{reaction:b.reaction});
      else await db('appreciations','POST',{entry:b.id,reaction:b.reaction});
      return ok();
    }
    if(['follow','unfollow','like','unlike'].includes(b.action)){
      const network=b.action.endsWith('follow');
      const table=network?'follows':'appreciations',column=network?'target':'entry';
      if(b.action.startsWith('un'))await db(table+'?member=eq.'+uid+'&'+column+'=eq.'+b.id,'DELETE');
      else await db(table,'POST',{[column]:b.id});
      return ok();
    }
    if(b.action==='comments'){
      const skip=b.offset??0;
      if(!Number.isSafeInteger(skip)||skip<0||skip>100000)return send(400,'Invalid page.');
      const rows=await db('discussion?select=*,profiles(name),entries(owner,closed)&entry=eq.'+b.id+'&order=created_at.desc,id.desc&limit=11&offset='+skip);
      await feed.attach(rows,'parent_id','discussion','body,profiles(name)',db);
      return ok({rows:rows.slice(0,10),more:rows.length>10});
    }
    if(b.action==='comment'){
      if(!await c.rate(req,cfg,'login',16,'discussion'))return send(429,'Please wait before posting another comment.');
      if(b.parent&&!c.uuid.test(b.parent))return send(400,'Invalid parent.');
      await db('discussion','POST',{entry:b.id,parent_id:b.parent||null,body:c.field(b.message,600,1)});
      return ok();
    }
    if(b.action==='removeComment'){
      await db('discussion?id=eq.'+b.id,'DELETE');
      return ok();
    }
    if(b.action==='track'){
      if(!b.status)await db('tracking?entry=eq.'+b.id+'&member=eq.'+uid,'DELETE');
      else {
        const [item]=await db('entries?select=kind&id=eq.'+b.id);
        const extra={Academy:['Learning','Completed'],Careers:['Applied','Interviewing'],Industry:['Contacted','Evaluating']};
        if(!item||!['Saved',...(extra[item.kind]||[])].includes(b.status))return send(400,'Invalid progress.');
        await db('tracking','POST',{member:uid,entry:b.id,status:b.status},'resolution=merge-duplicates');
      }
      return ok();
    }
    if(b.action==='direct'){
      const mode=b.mode,skip=b.offset??0;
      if(!['send','open','block','unblock'].includes(mode)||!Number.isInteger(skip)||skip<0||skip>100000||(skip&&mode!=='open'))return send(400,'Invalid conversation request.');
      const result=await db('rpc/sage_direct','POST',{mode,peer:b.id,content:mode==='send'?c.field(b.message,1200,1):null,skip_rows:skip});
      if(!result)return send(403,'Unable to message this member. Refresh to see the current conversation.');
      if(result.limited)return send(429,'Message limit reached. Please try again later.');
      if(mode==='send')await inbox.wake(cfg,[uid,b.id]);
      return ok({...result,rows:result.rows.slice(0,30).reverse(),more:result.rows.length>30});
    }
    if(b.action==='reviewCompany'){
      if(!await c.access(cfg,t,true)||uid===b.id)return send(403,'Founder review required.');
      if(!c.uuid.test(b.revision)||typeof b.approve!=='boolean')return send(400,'Invalid company review.');
      if(!await db('rpc/sage_review_company','POST',{company_id:b.id,version_id:b.revision,approve:b.approve}))
        return send(409,'The company page changed. Refresh and review it again.');
      return ok();
    }
    if(b.action==='downloadDelivery'&&handover){
      if(!c.uuid.test(b.file))return send(400,'Invalid file reference.');
      const file=await db('rpc/sage_handover','POST',{bid:b.id,op:'download',params:{file:b.file}});
      return file?ok(file):send(404,'File unavailable.');
    }
    if(b.action==='project'){
      if(!['select','submit','approve','revise'].includes(b.operation)||!Number.isInteger(b.expected)||b.expected<0||b.expected>5)
        return send(400,'Invalid project step.');
      const note=b.operation==='select'?'':c.field(b.note,800,3);
      if(b.file!=null){
        if(!handover||b.operation!=='submit'||typeof b.file.name!=='string'||typeof b.file.data!=='string'||
          !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}\.(sv|svh|v|vh|vhd|vhdl|txt|mem|hex|vcd|sdc)$/.test(b.file.name))
          return send(400,'Choose a supported engineering text file.');
        const bytes=Buffer.from(b.file.data,'base64');
        if(!bytes.length||bytes.length>98304||bytes.toString('base64')!==b.file.data||
          !Buffer.from(bytes.toString('utf8')).equals(bytes)||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(bytes.toString('utf8')))
          return send(400,'Upload UTF-8 text between 1 byte and 96 KiB.');
        const result=await db('rpc/sage_handover','POST',{bid:b.id,op:'submit',params:{step:b.expected,note,name:b.file.name,data:b.file.data}});
        return result===true?ok():send(409,'Delivery unavailable. Check the milestone status and file limits.');
      }
      if(!await db('rpc/sage_project_step','POST',{bid:b.id,operation:b.operation,expected:b.expected,note}))
        return send(409,'This step is unavailable. Refresh the conversation and check the current stage.');
      return ok();
    }
    if(b.action==='lesson'){
      if(!Number.isInteger(b.step)||b.step< -2||b.step>9)return send(400,'Invalid lesson.');
      const data=await db('rpc/sage_lesson','POST',{course:b.id,step:b.step});
      return data?ok(data):send(404,'Course unavailable.');
    }
    if(b.action==='stage'){
      if(!['New','Shortlisted','In progress','Completed','Declined'].includes(b.stage))return send(400,'Invalid stage.');
      const rows=await db('proposals?id=eq.'+b.id,'PATCH',{stage:b.stage},'return=representation');
      if(!rows.length)return send(403,'Only the listing owner can update progress.');
      return ok();
    }
    if(b.action==='thread'){
      const offset=b.offset??0;
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return send(400,'Invalid page.');
      const [proposal]=await db('proposals?select=*,profiles!proposals_sender_fkey(name),entries!proposals_entry_fkey(title,owner,kind,closed,assigned,profiles!entries_owner_fkey(name))&id=eq.'+b.id);
      if(!proposal)return send(404,'Conversation unavailable.');
      if(handover&&proposal.chosen)proposal.files=await db('rpc/sage_handover','POST',{bid:b.id,op:'list',params:{}});
      const rows=await db('replies?proposal=eq.'+b.id+'&order=created_at.desc,id.desc&limit=21&offset='+offset);
      if(offset===0)await db('receipts','POST',{member:uid,proposal:b.id,seen:proposal.activity_at},'resolution=merge-duplicates');
      return ok({proposal,rows:rows.slice(0,20).reverse(),more:rows.length>20});
    }
    if(b.action==='message'){
      await db('replies','POST',{proposal:b.id,body:c.field(b.message,1200,1)});
      return ok();
    }
    if(b.action==='person')return ok({profile:(await db('profiles?select=*,follows!follows_target_fkey(target)&id=eq.'+b.id))[0]});
    if(b.action==='reply'){
      const [item]=await db('entries?select=kind,owner,closed&id=eq.'+b.id);
      if(!item||item.closed||item.owner===uid)return send(400,'This listing is unavailable.');
      const response={entry:b.id,message:c.field(b.message,1200,10)};
      if(item.kind==='Request'){
        const plan=String(b.plan||'').split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
        if(!/^\d{1,9}(\.\d{1,2})?$/.test(String(b.amount))||Number(b.amount)<=0||
          !['NGN','USD','GBP','EUR','INR'].includes(b.currency)||!Number.isInteger(Number(b.days))||Number(b.days)<1||Number(b.days)>1095||
          !plan.length||plan.length>6||plan.some(t=>t.length<3||t.length>120))
          return send(400,'Enter a positive quote, 1–1095 days and 1–6 milestones of 3–120 characters.');
        Object.assign(response,{amount:Number(b.amount),currency:b.currency,days:Number(b.days),plan});
      }
      if(item.kind==='Careers')response.portfolio_url=website(b.portfolio_url);
      await db('proposals','POST',response);
    }
    else if(['close','reopen','remove','withdraw'].includes(b.action)){
      const target=(b.action==='withdraw'?'proposals':'entries')+'?id=eq.'+b.id;
      const patch=['close','reopen'].includes(b.action);
      const rows=await db(target,patch?'PATCH':'DELETE',patch?{closed:b.action==='close'}:undefined,'return=representation');
      if(!rows.length)return send(404,'Record unavailable.');
    }else return send(400,'Unknown action.');
    return ok();
  }catch(e){
    if(e.mfaStatus)return send(e.mfaStatus,e.message);
    if(e.status===413)return send(413,'Image allowance reached. Remove the image to publish text only.');
    if(b.action==='repost'&&e.status===409)return send(409,'Already reposted or the original is unavailable.');
    if(e.message==='Password screening unavailable')return send(503,'Password safety check unavailable. Please retry shortly. Your password has not changed.');
    if(e.status===409)return send(409,b.action==='reportEntry'?'You already reported this item. Check Help for replies.':b.action==='request'?'There is an open request for this topic. Check your recent requests.':'Already submitted. Check your inbox.');
    if(e.status===403)return send(403,'This action is unavailable.');
    if(e.status===400||e.message.startsWith('Invalid field'))return send(400,'Check the required fields and lengths.');
    return send(503,'Service unavailable. Please try again.');
  }
};
