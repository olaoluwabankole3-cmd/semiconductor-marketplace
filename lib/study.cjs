const {field,uuid}=require('./intake-server.cjs');
const tracks=['Source','Design','Supply','Teach','Learn','Hire','Careers','Explore'];
function input(b){
 if(b.op==='leave'||b.op==='state')return {};
 if(b.op==='join'&&typeof b.invite==='string'&&uuid.test(b.invite)&&tracks.includes(b.track)&&b.consent==='yes')
  return {invite:b.invite,track:b.track,consent:'yes'};
 if(b.op==='answer'&&['Completed','Partial','Blocked'].includes(b.outcome)&&['Phone','Computer','Tablet'].includes(b.device)&&Number.isInteger(b.ease)&&b.ease>=1&&b.ease<=5)
  return {outcome:b.outcome,device:b.device,ease:b.ease,note:field(b.note??'',600)};
 return null;
}
module.exports={input,tracks};
