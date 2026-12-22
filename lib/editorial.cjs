'use strict';
const c=require('./intake-server.cjs');
const channels=['Intelligence','Engineering','Academy','Challenges','Discussions','Opportunities','Research','Founders','Marketplace','Industries','Gallery'];
function story(input){
 const read=(field,max,min=0)=>{
  const value=input?.[field]??'';
  if(typeof value!=='string'||value.trim().length<min||value.length>max||/[\x00-\x08\x0b-\x1f]/.test(value))throw Error(field);
  return value.trim();
 };
 const channel=read('channel',30),audience=read('audience',20),art=read('art',20),source=read('source',700);
 if(!channels.includes(channel)||!['All','Verify','Design','Research','Learn','Source','Hire'].includes(audience)||!['','chip','wafer','die','engineering','fabrication','city','xor','and','wave'].includes(art))throw Error('category');
 if(source&&(!/^https:\/\//.test(source)||!URL.canParse(source)||new URL(source).username||new URL(source).password))throw Error('source');
 return {channel,audience,art,source,title:read('title',140,4),body:read('body',2000,10),answer:read('answer',900),featured:input.featured===true};
}
async function handle(req,res,cfg,b,admin){
 const fail=(n,message)=>c.send(res,n,{message});
 if(!(admin?['queue','write','wire']:['feed','event']).includes(b.op))return fail(403,'Editorial access denied.');
 let p={};
 if(b.op==='wire'){
  try{return c.send(res,200,{items:await require('./wire.cjs').wire()})}catch{return fail(503,'Sources unavailable.')}
 }
 if(b.op==='write'){
  try{
   const item=story(b.story);
   if(!['draft','review','approved','rejected','release'].includes(b.state))throw Error('state');
   if(b.id&&(!c.uuid.test(b.id)||!Number.isInteger(b.revision)))throw Error('revision');
   if(b.state==='release'&&['Research','Opportunities','Intelligence'].includes(item.channel)&&!item.source)throw Error('source');
   p={id:b.id||null,revision:b.revision,story:item,state:b.state,date:b.date?new Date(b.date).toISOString():null};
  }catch{return fail(400,'Check the fields. Industry, research and opportunity releases need an HTTPS source.')}
 }else if(b.op==='event'){
  if(!c.uuid.test(b.id)||!['like','save','open','source'].includes(b.kind))return fail(400,'Invalid editorial action.');
  p={id:b.id,kind:b.kind,active:b.active!==false};
 }
 const r=await c.request(cfg,'/rest/v1/rpc/sage_edition',{method:'POST',token:c.token(req),data:{op:b.op,p}});
 if(!r.ok)return fail(r.status===403?403:503,'Editorial service unavailable.');
 if(r.data?.conflict)return fail(409,'Another edit was saved. Copy your changes before refreshing.');
 return c.send(res,200,{result:r.data});
}
module.exports={story,handle};
