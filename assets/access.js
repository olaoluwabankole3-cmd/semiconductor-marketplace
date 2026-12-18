'use strict';
// Keep the same input node so password managers, selection and autofill survive.
document.addEventListener('click',event=>{
 const control=event.target.closest('.reveal-password');
 if(!control)return;
 const input=document.getElementById(control.getAttribute('aria-controls'));
 if(!input||input.form!==control.form)return;
 const reveal=input.type==='password';
 input.type=reveal?'text':'password';
 control.setAttribute('aria-pressed',String(reveal));
 control.setAttribute('aria-label',reveal?'Hide password':'Show password');
});
document.addEventListener('submit',event=>{
 const control=event.target.querySelector('.reveal-password[aria-pressed="true"]');
 if(control)control.click();
},true);
