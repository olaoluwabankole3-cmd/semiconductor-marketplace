'use strict';
(()=>{
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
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
