'use strict';
const logic=require('../app/logic.js');
const units=['Design','Verification','Systems','Research'];
async function handle(b,db,c,req,cfg,ok,send){
 const bad=()=>send(400,'Check the team, role and project details.');
 const {op}=b;
 if(!['hub','invite','accept','leave','remove','create','decide'].includes(op))return bad();
 const args={op,target:null,unit_name:null,job_name:null,details:null,task_key:null,ver:null};
 if(!['hub','create'].includes(op)){
  if(typeof b.id!=='string'||!c.uuid.test(b.id))return bad();
  args.target=b.id;
 }
 if(op==='invite'||op==='create'){
  if(!units.includes(b.unit))return bad();
  args.unit_name=b.unit;
  if(op==='invite'){
   if(!['Engineer','Reviewer'].includes(b.role))return bad();
   args.job_name=b.role;
  }else{
   if(!logic.missions.some(m=>m.key===b.key))return bad();
   args.details=c.field(b.title,80,3);args.task_key=b.key;
  }
  if(!await c.rate(req,cfg,'login',op==='invite'?8:16,'org-'+op))return send(429,'Please wait before trying again.');
 }
 if(op==='decide'){
  if(!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>2147483647||!['Approved','Changes requested'].includes(b.verdict))return bad();
  args.ver=b.revision;args.job_name=b.verdict;args.details=c.field(b.note,500,10);
  if(b.verdict==='Approved'){
   const r=await db('rpc/sage_design','POST',{op:'read',rid:b.id,peer:null,revision:b.revision,task_key:null,content:null,circuit:null,skip_rows:0});
   if(!r?.org?.canReview||!logic.simulate(r.task,r.gates)?.ok)return send(409,'Approval requires the latest assignment and a passing circuit.');
  }
 }
 const result=await db('rpc/sage_organization','POST',args);
 if(!result)return send(409,'This action is unavailable. Check company review, invitations and the current revision.');
 return ok(result);
}
module.exports={handle};
