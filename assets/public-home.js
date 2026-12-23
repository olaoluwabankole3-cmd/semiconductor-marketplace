'use strict';
(()=>{
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 const chipCity=document.getElementById('chip-city');
 const stage=chipCity.querySelector('.home-chip-stage');
 const host=stage.querySelector('.home-chip-canvas');
 const nav=document.querySelector('.public-nav');
 const clamp=value=>Math.max(0,Math.min(1,value));
 let scene,attempted=false,frame=0,shown=0,lastFrame=0,exitAnimation;
 function clearChipExit(){
  exitAnimation?.cancel();
  exitAnimation=undefined;
  if(stage.style.translate)stage.style.translate='';
  stage.style.removeProperty('--chip-exit');
 }
 function paintChip(time){
  frame=0;
  const bounds=chipCity.getBoundingClientRect();
  const navBottom=nav.getBoundingClientRect().bottom;
  if(motion.matches||bounds.bottom<=navBottom||bounds.top>=innerHeight+280){
   clearChipExit();
   scene?.render(shown,false);
   lastFrame=0;
   return;
  }
  if(!attempted){
   attempted=true;
   scene=window.FuseScene?.start({host});
   if(scene)chipCity.classList.add('is-animated');
  }
  if(!scene)return;
  const stageBounds=stage.getBoundingClientRect();
  if(stageBounds.top>=innerHeight||stageBounds.bottom<=navBottom){
   clearChipExit();
   scene.render(shown,false);
   lastFrame=0;
   return;
  }
  const travel=Math.max(1,chipCity.offsetHeight-stage.offsetHeight);
  const approach=Math.min(stageBounds.height*.58,(innerHeight-navBottom)*.55);
  // Use the incoming scroll to frame the closed chip before the lid begins to lift.
  const entry=.24*clamp(1-(bounds.top-navBottom)/approach);
  const target=entry+.76*clamp((navBottom-bounds.top)/(travel*.92));
  // Touch momentum can jump several scroll positions in one frame. Glide through them.
  const elapsed=lastFrame?Math.min(32,time-lastFrame):16.7;
  const difference=target-shown;
  const step=Math.min(Math.abs(difference)*(1-Math.exp(-elapsed/72)),elapsed/740);
  const wasPlaying=lastFrame>0&&shown>0;
  shown=Math.abs(difference)<.001?target:shown+Math.sign(difference)*step;
  scene.render(shown);
  // A fast swipe can reach the exit before the renderer catches up. Keep the
  // viewport covered until that reveal finishes, without intercepting scroll.
  const exitOffset=Math.max(0,navBottom+stageBounds.height-bounds.bottom);
  if(!exitOffset){
   clearChipExit();
  }else if(wasPlaying&&shown<1){
   stage.style.translate='0 '+exitOffset+'px';
  }else{
   if(stage.style.translate){
    stage.style.translate='';
    exitAnimation=stage.animate([{translate:'0 '+exitOffset+'px'},{translate:'0 0'}],{
     duration:240,easing:'cubic-bezier(.2,.7,.3,1)'
    });
   }
   // Fade the caption as the city actually moves out, including after a fast swipe.
   const visibleExit=navBottom+stageBounds.height-stageBounds.bottom;
   stage.style.setProperty('--chip-exit',clamp(visibleExit/96));
  }
  lastFrame=time;
  if(shown!==target||exitAnimation?.playState==='running')scheduleChip();
 }
 function scheduleChip(){
  if(!frame)frame=requestAnimationFrame(paintChip);
 }
 addEventListener('scroll',scheduleChip,{passive:true});
 addEventListener('resize',scheduleChip,{passive:true});
 motion.addEventListener('change',scheduleChip);
 host.addEventListener('webglcontextlost',()=>{
  clearChipExit();
  scene=null;
  chipCity.classList.remove('is-animated');
 },true);
 scheduleChip();
 const tablist=document.querySelector('.home-role-tabs');
 const tabs=[...tablist.querySelectorAll('[role=tab]')];
 const panels=tabs.map(tab=>document.getElementById(tab.getAttribute('aria-controls')));
 function showRole(index,animate=false){
  tabs.forEach((tab,i)=>{
   const selected=i===index;
   tab.setAttribute('aria-selected',String(selected));
   tab.tabIndex=selected?0:-1;
   panels[i].hidden=!selected;
  });
  if(animate&&!motion.matches)panels[index].animate(
   [{opacity:.68,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],
   {duration:260,easing:'ease-out'}
  );
 }
 panels.forEach((panel,i)=>{
  panel.setAttribute('role','tabpanel');
  panel.setAttribute('aria-labelledby',tabs[i].id);
  tabs[i].addEventListener('click',()=>showRole(i,true));
 });
 tablist.addEventListener('keydown',event=>{
  const current=tabs.indexOf(event.target);
  if(current<0)return;
  const next={ArrowLeft:(current+tabs.length-1)%tabs.length,ArrowRight:(current+1)%tabs.length,Home:0,End:tabs.length-1}[event.key];
  if(next===undefined)return;
  event.preventDefault();
  showRole(next,true);
  tabs[next].focus();
 });
 showRole(0);
 tablist.hidden=false;

 const circuit=document.querySelector('.home-circuit');
 const inputs=circuit.querySelector('.home-circuit-inputs');
 const [sensor,mute]=inputs.querySelectorAll('input');
 const result=circuit.querySelector('.home-circuit-result strong');
 const rows=window.SageLogic?.simulate('alarm',[['NOT','B'],['AND','A','G1']])?.rows;
 if(rows?.length){
  function updateCircuit(){
   const row=rows[Number(sensor.checked)*2+Number(mute.checked)];
   circuit.dataset.sensor=sensor.checked?'on':'off';
   circuit.dataset.mute=mute.checked?'on':'off';
   circuit.dataset.output=row.out?'on':'off';
   result.textContent=row.out?'On':'Off';
  }
  inputs.addEventListener('change',updateCircuit);
  updateCircuit();
  inputs.hidden=false;
 }

 if(!motion.matches&&'IntersectionObserver' in window){
  const observer=new IntersectionObserver(entries=>{
   entries.forEach(({target,isIntersecting})=>{
    if(!isIntersecting)return;
    if(!motion.matches)target.animate(
     [{opacity:.72,transform:'translateY(22px)'},{opacity:1,transform:'translateY(0)'}],
     {duration:520,easing:'cubic-bezier(.2,.7,.3,1)'}
    );
    observer.unobserve(target);
   });
  },{threshold:.16});
  document.querySelectorAll('[data-home-reveal]').forEach(node=>observer.observe(node));
 }
})();
