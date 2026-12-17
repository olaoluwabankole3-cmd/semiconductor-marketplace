'use strict';
const logic=require('../app/logic.js');
async function browse(b,db,ok,send){
 const {key='',skip=0}=b;
 if((key!==''&&!logic.missions.some(m=>m.key===key))||!Number.isSafeInteger(skip)||skip<0||skip>12000)
  return send(400,'Choose a circuit family and page.');
 const query=new URLSearchParams({
  select:'id,owner,title,kind,snippet,details,created_at,profiles!entries_owner_fkey(name)',
  kind:'eq.Portfolio',closed:'eq.false',review_hold:'eq.false',
  snippet:'like.SAGE/1 '+key+'*',order:'created_at.desc,id.desc',limit:13,offset:skip
 });
 const rows=await db('entries?'+query);
 const items=rows.slice(0,12).filter(row=>{
  const test=logic.inspect(row);
  return test&&(!key||test.m.key===key);
 });
 return ok({items,more:rows.length>12});
}
module.exports={browse};
