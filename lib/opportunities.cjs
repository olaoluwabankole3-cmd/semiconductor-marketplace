const {field}=require('./intake-server.cjs');
const tracks={
 Academy:[['Beginner','Intermediate','Advanced'],['Under an hour','1–4 hours','5–10 hours','Over 10 hours']],
 Careers:[['Full-time','Part-time','Internship','Contract','Fellowship'],['Remote','Hybrid','On-site']],
 Industry:[['Fabrication','Packaging','Testing','Design','Equipment','Materials'],['Prototype','Pilot production','Volume production','All scales']]
};
const supports=kind=>Object.hasOwn(tracks,kind);
function attributes(kind,b){
 if(!supports(kind))return {};
 const [types,modes]=tracks[kind];
 const type=b.track_type??'',mode=b.track_mode??'';
 if((type!==''&&!types.includes(type))||(mode!==''&&!modes.includes(mode)))throw Error('Invalid field: listing options');
 return {track_type:type,track_mode:mode,track_place:kind==='Academy'?'':field(b.track_place??'',100),track_note:field(b.track_note??'',240)};
}
function filter(params,b,uid){
 if(!supports(b.view))return;
 const {track_type:type,track_mode:mode}=attributes(b.view,b);
 if(mode)params.set('track_mode','eq.'+mode);
 if(type){
  if(b.view==='Industry')params.set('and','(or(track_type.eq.'+type+',and(track_type.eq."",or(title.ilike.*'+type+'*,details.ilike.*'+type+'*))))');
  else params.set('track_type','eq.'+type);
 }
 if(b.view==='Academy'&&b.courses===true)params.set('lesson_count','gt.0');
 if(b.shelf==='saved'||b.shelf==='activity'){
   const relation=b.shelf==='saved'?'tracking':b.view==='Academy'?'course_progress':'proposals';
   params.set('select',params.get('select').replace(relation+'(',relation+'!inner('));
   params.set(relation+(relation==='proposals'?'.sender':'.member'),'eq.'+uid);
   params.delete('closed');
 }
}
module.exports={attributes,filter,tracks,supports};
