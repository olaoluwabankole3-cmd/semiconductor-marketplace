'use strict';
const skills=['Digital logic','RTL design','Verification','FPGA','Physical design','Analog design','Embedded systems','Packaging'];
const badge=row=>row.peers>=2&&row.projects>=2;
async function handle(b,db,c,req,cfg,ok,send){
 const {op,skip=0}=b,uuid=v=>typeof v==='string'&&c.uuid.test(v);
 if(!['history','project','write','remove','find'].includes(op)||!Number.isSafeInteger(skip)||skip<0||skip>12000||
   (op!=='find'&&!uuid(b.id))||(['write','find'].includes(op)&&!skills.includes(b.skill)))return send(400,'Check the project and skill.');
 const args={op,target:op==='find'?null:b.id,version_id:null,topic:op==='find'?b.skill:null,feedback:null,support:null,skip_rows:skip};
 if(op==='write'){
  if(!uuid(b.version)||typeof b.endorsed!=='boolean')return send(400,'Refresh the project before reviewing.');
  Object.assign(args,{version_id:b.version,topic:b.skill,feedback:c.field(b.note,600,30),support:b.endorsed});
  if(!await c.rate(req,cfg,'login',12,'peer-review'))return send(429,'Please wait before writing another review.');
 }
 const mixed=process.env.SAGE_PRIVATE_CIRCUITS==='true'&&process.env.SAGE_COHORT!=='true';
 let result=(mixed||process.env.SAGE_COHORT==='true')&&['project','write','remove'].includes(op)
   ?await db('rpc/sage_cohort','POST',{op,payload:{id:b.id,skip,version:args.version_id,
     skill:args.topic,note:args.feedback,endorsed:args.support}})
   :await db('rpc/sage_reputation','POST',args);
 if(mixed&&result?.publicRoute===true)result=await db('rpc/sage_reputation','POST',args);
 if(!result)return send(409,'This review or project is unavailable. Refresh to see the current version.');
 for(const field of ['people','skills'])if(result[field])for(const row of result[field])row.specialist=badge(row);
 return ok(result);
}
module.exports={badge,handle};
