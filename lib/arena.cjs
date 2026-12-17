'use strict';
const logic=require('../app/logic.js');
const valid=k=>logic.missions.some(m=>m.key===k);
const offers=['Portfolio feedback','Mentor conversation'];
function progress(rows){
 const best=new Map();
 for(const row of rows){
  const test=logic.inspect(row);
  if(!test)continue;
  const key=test.m.key,gates=test.gates.length;
  if(!best.has(key)||best.get(key).gates>gates)best.set(key,{key,gates,id:row.id});
 }
 const n=best.size;
 return {level:n>=5?'III':n>=3?'II':n?'I':'Unranked',solved:[...best.values()]};
}
async function portfolio(db,uid){
 const q=new URLSearchParams({select:'id,kind,title,snippet',owner:'eq.'+uid,kind:'eq.Portfolio',closed:'eq.false',review_hold:'eq.false',snippet:'like.SAGE/1 *',order:'created_at.desc,id.desc',limit:251});
 const rows=await db('entries?'+q);
 return {...progress(rows.slice(0,250)),limited:rows.length>250};
}
function score(rows,room,task,uid){
 const people=new Map(),relay=room==='relay';
 for(const row of rows){
  const test=logic.inspect(row);
  if(!test||test.m.key!==(relay?(row.paired?'carry':'sum'):task))continue;
  people.set(row.slot,{slot:row.slot,paired:row.paired,member:row.member,name:row.name,id:row.id,gates:test.gates.length});
 }
 const pairs=new Map([...people.values()].filter(p=>p.paired).map(p=>[p.paired,p]));
 const ranked=[],open=[];
 for(const p of people.values()){
  if(p.paired)continue;
  const partner=pairs.get(p.slot);
  if(relay&&!partner){open.push(p);continue;}
  if(partner?.member===p.member)continue;
  ranked.push({members:partner?[p,partner]:[p],gates:p.gates+(partner?.gates||0)});
 }
 ranked.sort((a,b)=>a.gates-b.gates||a.members[0].slot.localeCompare(b.members[0].slot));
 ranked.forEach((x,i)=>{x.rank=i&&ranked[i-1].gates===x.gates?ranked[i-1].rank:i+1;});
 return {entered:rows.some(r=>r.member===uid),total:ranked.length,ranked:ranked.filter((x,i)=>i<25||x.members.some(p=>p.member===uid)),open:open.sort((a,b)=>Number(b.member===uid)-Number(a.member===uid)).slice(0,25)};
}
async function arena(b,db,uid,c,req,cfg,ok,send){
 const {op,room=null,partner=null}=b;
 if(!['list','host','end','read','enter','leave'].includes(op)||
  (!['list','host'].includes(op)&&!(room==='relay'||valid(room)||typeof room==='string'&&c.uuid.test(room)))||
  (partner!==null&&(op!=='enter'||room!=='relay'||typeof partner!=='string'||!c.uuid.test(partner))))return send(400,'Invalid competition.');
 const args={op,room,partner,project_id:null,task_key:null,benefit:null,code:null};
 if(op==='host'){
  if(!valid(b.task)||!offers.includes(b.offer))return send(400,'Choose a mission and opportunity.');
  args.task_key=b.task;args.benefit=b.offer;
 }
 if(op==='enter'){
  if(typeof b.project!=='string'||!c.uuid.test(b.project))return send(400,'Choose a circuit.');
  const [row]=await db('entries?select=kind,title,snippet,closed,review_hold&id=eq.'+b.project+'&owner=eq.'+uid);
  const test=logic.inspect(row);
  if(!test)return send(400,'Publish a passing circuit first.');
  args.project_id=b.project;args.task_key=test.m.key;args.code=row.snippet;
 }
 if(['host','enter'].includes(op)&&!await c.rate(req,cfg,'login',16,'competitions'))return send(429,'Please wait before entering again.');
 const result=await db('rpc/sage_logic_arena','POST',args);
 if(!result)return send(409,'This spot or challenge is unavailable. Refresh and check your entry.');
 if(op!=='read')return ok(result);
 return ok({task:result.task,...score(result.rows,room,result.task,uid),...await portfolio(db,uid)});
}
module.exports={arena,score,progress,portfolio};
