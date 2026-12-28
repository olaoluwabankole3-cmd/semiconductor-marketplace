'use strict';
// Apply before CSS paints. Only device preferences belong in this key.
window.sagePreferences=(()=>{
 const key='sage:appearance:v1',root=document.documentElement;
 const system=matchMedia('(prefers-color-scheme: dark)');
 const themes=['light','dark','system'];
 let mode='system',reduced=false,paint;
 function load(){
  try{
   const saved=JSON.parse(localStorage.getItem(key)||'{}');
   mode=themes.includes(saved?.theme)?saved.theme:'system';
   reduced=saved?.reduced===true;
  }catch{}
 }
 function sync(){
  const dark=mode==='dark'||(mode==='system'&&system.matches);
  // A panel repaints immediately. Its buttons must not fade from the previous palette.
  if(document.body&&root.classList.contains('sage-dark')!==dark){
   root.classList.add('sage-repainting');
   cancelAnimationFrame(paint);
   paint=requestAnimationFrame(()=>{
    paint=requestAnimationFrame(()=>root.classList.remove('sage-repainting'));
   });
  }
  root.classList.toggle('entry-light',!dark);
  root.classList.toggle('sage-dark',dark);
  root.classList.toggle('sage-still',reduced);
  document.querySelector('.entry-theme')?.setAttribute('aria-label',dark?'Use light theme':'Use dark theme');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#0b1512':'#102b25');
  for(const input of document.querySelectorAll('.prefs input[name=sage-theme]'))input.checked=input.value===mode;
  const motion=document.getElementById('pref-motion');
  if(motion)motion.checked=reduced;
 }
 function save(){
  sync();
  let message='Saved on this device';
  try{localStorage.setItem(key,JSON.stringify({theme:mode,reduced}));}
  catch{message='Applied for now. Browser storage is unavailable.';}
  const status=document.getElementById('pref-status');
  if(status)status.textContent=message;
 }
 const paths={
  light:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  dark:'M20.7 14a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z',
  system:'M3 4h18v13H3zM8 21h8m-4-4v4',
  security:'M12 2 3.8 5v6q0 7 8.2 11 8.2-4 8.2-11V5zM8.5 12l2.4 2.4 4.8-5',
  privacy:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 0 1 6 0c0 2-3 2.4-3 5m0 3v.2',
  logout:'M10 4H4v16h6m-1-8h12m-4-4 4 4-4 4',
  motion:'M3 8h9M3 12h5m-5 4h9m2-9 6 5-6 5',
  next:'m9 6 6 6-6 6',edit:'m15 5 4 4M4 20l4.5-1L21 6.5 17.5 3 5 15.5z'
 };
 const mark=k=>'<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
 function option(theme){
  return '<label class="pref-option"><input type="radio" name="sage-theme" value="'+theme+'">'+
   '<span class="pref-display '+theme+'" aria-hidden="true"><span></span></span>'+
   '<span class="pref-label">'+mark(theme)+theme[0].toUpperCase()+theme.slice(1)+'<i></i></span></label>';
 }
 function row(action,label){
  const tag=action==='privacy'?'a':'button';
  const attr=tag==='a'?'href="/app/privacy.html"':'type="button" data-action="'+action+'"';
  return '<'+tag+' '+attr+' class="pref-row">'+mark(action)+'<span>'+label+'</span>'+mark('next')+'</'+tag+'>';
 }
 function render(view,profile,face,esc){
  view.innerHTML=`<div class="prefs">
   <h1 tabindex="-1">Settings</h1>
   <div class="pref-layout">
    <section class="pref-box pref-appearance" aria-labelledby="pref-appearance">
     <h2 id="pref-appearance">Appearance</h2>
     <p>Choose a theme for this browser. System follows your device.</p>
     <div class="pref-options" role="radiogroup" aria-label="Theme">${themes.map(option).join('')}</div>
     <label class="pref-row">${mark('motion')}<span>Reduce motion</span><input type="checkbox" role="switch" id="pref-motion"></label>
     <p role="status" id="pref-status"></p>
    </section>
    <div class="pref-side">
     <section class="pref-box"><h2>Account</h2>
      <button type="button" class="pref-row pref-member" data-action="edit">${face(profile)}<span>${esc(profile.name)}<small>Edit profile</small></span>${mark('edit')}</button>
      ${row('security','Account security')}${row('logout','Sign out')}
     </section>
     <section class="pref-box"><h2>Help & privacy</h2>${row('help','Help and feedback')}${row('privacy','Privacy policy')}</section>
    </div>
   </div></div>`;
  sync();
  view.querySelector('.prefs h1').focus({preventScroll:true});
 }
 document.addEventListener('change',e=>{
  if(!e.target.closest('.prefs'))return;
  if(e.target.name==='sage-theme'&&themes.includes(e.target.value))mode=e.target.value;
  else if(e.target.id==='pref-motion')reduced=e.target.checked;
  else return;
  save();
 });
 window.addEventListener('storage',event=>{
  if(event.key===key||event.key===null){load();sync();}
 });
 system.addEventListener('change',sync);
 load();sync();
 return {sync,render,toggle(){mode=root.classList.contains('sage-dark')?'light':'dark';save();}};
})();
