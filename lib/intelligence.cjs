'use strict';
const {tracks}=require('../app/pathways.js');
const {portfolio}=require('./arena.cjs');
async function handle(b,db,uid,c,ok,send){
 const {op}=b;
 const bad=()=>send(400,'Choose a valid recommendation setting.');
 if(!['read','focus','hide','restore'].includes(op))return bad();
 if(op!=='read'){
  const change={op,topic:null,ref:null};
  if(op==='focus'){
   if(b.focus!==''&&!tracks.some(([key])=>key===b.focus))return bad();
   change.topic=b.focus;
  }
  if(op==='hide'){
   if(!['person','listing'].includes(b.category)||typeof b.id!=='string'||!c.uuid.test(b.id)||b.id===uid)return bad();
   change.topic=b.category;change.ref=b.id;
  }
  if(!await db('rpc/sage_focus','POST',change))return bad();
  return ok();
 }
 const [matches,progress]=await Promise.all([db('rpc/sage_discover','POST',{skip_rows:0}),portfolio(db,uid)]);
 const {focus,hidden,keywords,evidence,people,picks}=matches;
 return ok({focus,hidden,keywords,evidence,people,picks,progress});
}
module.exports={handle};
