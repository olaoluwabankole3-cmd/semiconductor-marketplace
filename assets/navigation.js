'use strict';
(()=>{
 document.documentElement.classList.replace('no-js','js');
 const year=document.querySelector('[data-year]');
 if(year)year.textContent=String(new Date().getFullYear());
 if(location.pathname==='/'||location.pathname==='/index.html'){
  const pages={
   film:'/ecosystem/#film',districts:'/ecosystem/#districts',products:'/products/',
   journeys:'/how-it-works/',vision:'/about/',trust:'/about/#trust',join:'/about/#join',faq:'/faq/'
  };
  for(const product of ['network','academy','marketplace','careers','industry'])pages['product-'+product]='/products/'+product+'/';
  const oldSection=location.hash.slice(1);
  if(Object.hasOwn(pages,oldSection))location.replace(pages[oldSection]);
 }
 const button=document.getElementById('menu'),links=document.getElementById('navlinks');
 if(!button||!links)return;
 const close=()=>{
  links.classList.remove('open');
  button.setAttribute('aria-expanded','false');
 };
 button.addEventListener('click',()=>button.setAttribute('aria-expanded',String(links.classList.toggle('open'))));
 links.addEventListener('click',e=>{if(e.target.closest('a'))close();});
 document.addEventListener('click',e=>{if(!links.contains(e.target)&&!button.contains(e.target))close();});
 document.addEventListener('focusin',e=>{if(!links.contains(e.target)&&!button.contains(e.target))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&links.classList.contains('open')){close();button.focus();}});
 window.matchMedia('(max-width: 900px)').addEventListener('change',close);
})();
