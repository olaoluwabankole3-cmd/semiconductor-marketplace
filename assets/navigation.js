'use strict';
(()=>{
 const year=document.querySelector('[data-year]');
 if(year)year.textContent=String(new Date().getFullYear());
 const button=document.getElementById('menu'),links=document.getElementById('navlinks');
 if(!button||!links)return;
 function close(){
  links.classList.remove('open');
  button.setAttribute('aria-expanded','false');
 }
 document.addEventListener('click',e=>{if(!links.contains(e.target)&&!button.contains(e.target))close();});
 document.addEventListener('focusin',e=>{if(!links.contains(e.target)&&e.target!==button)close();});
 links.addEventListener('keydown',e=>{if(e.key==='Escape'){close();button.focus();}});
 window.matchMedia('(max-width: 900px)').addEventListener('change',close);
})();
