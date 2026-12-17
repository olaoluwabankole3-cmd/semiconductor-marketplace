'use strict';
const engine=require('../app/logic.js');
async function handle(b,db,c,req,cfg,ok,send){
 const uuid=x=>typeof x==='string'&&c.uuid.test(x);
 const {op,skip=0}=b;
 const invalid=()=>send(400,'Check the project, revision and circuit inputs.');
 if(!['create','list','read','invite','accept','leave','remove','note','delete','save'].includes(op)||
    !Number.isSafeInteger(skip)||skip<0||skip>12000)return invalid();
 const args={op,rid:null,peer:null,revision:null,task_key:null,content:null,circuit:null,skip_rows:skip};
 if(!['create','list'].includes(op)){
  if(!uuid(b.id))return invalid();
  args.rid=b.id;
 }
 if(['invite','remove'].includes(op)){
  if(!uuid(b.peer))return invalid();
  args.peer=b.peer;
 }
 if(['save','note'].includes(op)||(op==='read'&&b.revision!=null)){
  if(!Number.isSafeInteger(b.revision)||b.revision<1||b.revision>2147483647)return invalid();
  args.revision=b.revision;
 }
 if(op==='create'||op==='save'){
  if(!engine.missions.some(m=>m.key===b.key))return invalid();
  args.task_key=b.key;
  if(op==='save'){
   if(!engine.simulate(b.key,b.gates))return invalid();
   args.circuit=b.gates;
  }
 }
 if(['create','save','note'].includes(op))args.content=c.field(b.content,op==='note'?800:op==='save'?200:80,op==='note'?1:3);
 if(['create','save','note','invite'].includes(op)&&!await c.rate(req,cfg,'login',op==='invite'?8:24,'team-'+op))
  return send(429,'Please wait before trying again.');
 const result=await db('rpc/sage_design','POST',args);
 if(!result)return send(409,'Unavailable or unchanged. Refresh the project and check your access.');
 if(op==='read'&&!engine.simulate(result.task,result.gates))return send(409,'This revision cannot be simulated.');
 return ok(result);
}
module.exports={handle};
