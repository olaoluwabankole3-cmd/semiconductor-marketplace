'use strict';
// Presentation only. Keep credentials, validation and session state in the existing forms.
(()=>{
 const story=document.querySelector('.entry-story');
 const theme=document.querySelector('.entry-theme');
 const slides=story.querySelectorAll('p');
 theme.addEventListener('click',()=>window.sagePreferences.toggle());
 window.sagePreferences.sync();
 let index=0;
 story.addEventListener('click',event=>{
  const button=event.target.closest('[data-slide]');
  if(!button)return;
  index=(index+Number(button.dataset.slide)+slides.length)%slides.length;
  slides.forEach((slide,i)=>{slide.hidden=i!==index});
  story.parentElement.dataset.slideIndex=String(index);
 });
 // Caps Lock state is only available from hardware keyboard events.
 const view=document.getElementById('view');
 function capsLock(event){
  const input=event.target;
  if(input.id!=='access-password'||input.form?.dataset.action!=='login')return;
  let hint=document.getElementById('entry-caps');
  const active=event.type!=='focusout'&&event.getModifierState?.('CapsLock');
  if(!hint&&active){
   hint=document.createElement('span');
   hint.id='entry-caps';
   hint.setAttribute('role','status');
   input.parentElement.after(hint);
  }
  if(hint)hint.textContent=active?'Caps Lock is on':'';
 }
 for(const type of ['keydown','keyup','focusout'])view.addEventListener(type,capsLock);
})();
