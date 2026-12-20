'use strict';
const lengths={first:40,last:39,birth:10,handle:24,role:40,focus:90,experience:80,name:80,skills:240,headline:120,location:100,website:500,bio:800};
const paths={learn:'Learn',grow:'Learn',find:'Source',offer:'Design',ip:'Source',job:'Careers',hire:'Hire',research:'Explore',network:'Explore',invest:'Explore',teach:'Teach',supply:'Supply'};
function clean(input,finish){
 const fail=message=>{throw Object.assign(new Error(message),{setup:true})};
 const out={};
 for(const [key,max] of Object.entries(lengths)){
  const v=input[key]??'';
  if(typeof v!=='string'||v.length>max||/[\x00-\x1f\x7f]/.test(v))fail('Check the length and formatting of your details.');
  out[key]=v.trim();
 }
 out.handle=out.handle.toLowerCase();
 out.step=Number.isInteger(input.step)&&input.step>=1&&input.step<=6?input.step:1;
 out.interests=Array.isArray(input.interests)?[...new Set(input.interests.filter(v=>typeof v==='string'&&Object.hasOwn(paths,v)))]:[];
 if(out.birth){
  const date=new Date(out.birth+'T00:00:00Z');
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==out.birth||out.birth<'1900-01-01'||date>Date.now())fail('Check your date of birth.');
 }
 out.photo=input.photo||'';
 if(typeof out.photo!=='string'||out.photo.length>32768||out.photo&&!/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/=]+$/.test(out.photo))fail('Choose a smaller profile photo.');
 if(!finish)return out;
 if(!/^[a-z][a-z0-9_]{2,23}$/.test(out.handle)||/^(admin|support|sage|founder|moderator|security|staff|official)(_|$)/.test(out.handle))fail('Choose another profile username.');
 if(!out.first||!out.last||!out.role||!out.interests.length||out.name.length<2||out.skills.length<2||out.headline.length<3)fail('Complete your name, role, interests and public profile.');
 if(out.website&&(!URL.canParse(out.website)||!out.website.startsWith('https://')||new URL(out.website).username||new URL(out.website).password))fail('Use a public HTTPS link.');
 const {first,last,birth,handle,role,focus,experience,interests,name,skills,headline,location,website,bio,photo}=out;
 return {handle,settings:{first,last,birth,role,focus,experience,interests},profile:{name,skills,headline,location,website,bio,photo,goal:paths[interests[0]]}};
}
module.exports={clean};
