'use strict';
// Show authenticator setup only when supported for this sign-in method.
// Setup material lives only in the open dialog. No storage, external QR service or clipboard.
window.sageMfa=(()=>{
 const heading='<div class="mfa-panel"><small>Account security</small>';
 const button=(action,label,id='')=>btn(action,label,id,'mfa-link');
 const explain='<details class="mfa-help"><summary>Lost your phone?</summary><p>Choose your backup authenticator above if you added one. Otherwise, use your saved setup key in an authenticator app and choose time-based codes. Your password recovery code can’t replace this step.</p><p>Without either, contact SAGE support for an identity check. Never send your codes or setup key.</p></details>';
 function challenge(list,optional=false){
  const choice=list.length>1?'<label>Authenticator<select name="factor">'+list.map(f=>'<option value="'+esc(f.id)+'">'+esc(f.name)+'</option>').join('')+'</select></label>':'';
  return choice+'<label>6-digit code<input type="text" name="otp" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" '+(optional?'':'required')+'></label>';
 }
 function prompt(list){
  if(!list?.length)return gate();
  gate();history.replaceState(null,'','/app/');
  document.title='Verify sign-in · SAGE';
  view.innerHTML='<section class="access-screen" data-screen="verify" aria-labelledby="access-title">'+
   btn('mfaCancel','Back to sign in','','access-back')+
   '<h1 id="access-title" tabindex="-1">Verify sign-in</h1><p class="access-intro">Enter the current code from your SAGE authenticator. You have five minutes.</p>'+
   '<p id="access-note" role="status" aria-live="polite"></p>'+
   form('mfaLogin',challenge(list),'Verify and sign in')+explain+'</section>';
  $('#access-title').focus({preventScroll:true});
 }
 async function status(){
  const {factors}=await api('mfaStatus');
  if(!me||(!modal.open&&!document.querySelector('[data-screen=security]')))return;
  me.mfaVerified=!!factors.length;
  const intro='<h2>Two-factor authentication</h2><span class="mfa-flag">'+(factors.length?'On':'Off')+'</span>';
  const setup=factors.length?'<p>A code is required each time you sign in. Keep a backup in case you lose your phone.</p>'+
   factors.map(f=>'<div class="mfa-device"><strong>'+esc(f.name)+'</strong>'+button('mfaRemoveView','Remove',f.id)+'</div>').join('')+
   (factors.length<2?'<p>Use a second device as a backup. Confirm with your current authenticator first.</p>'+
   form('mfaEnroll',challenge(factors),'Add backup authenticator'):''):
   '<p>Protect your projects and messages with a free authenticator app. Confirm your SAGE password, then connect your phone.</p>'+
   form('mfaEnroll','<label>Current SAGE password<input name="password" type="password" autocomplete="current-password" required maxlength="256"></label>','Set up authenticator');
  openEditor(heading+intro+setup+'</div>');
 }
 async function actMfa(action,id,data){
  switch(action){
   case 'mfaContinue':return prompt((await api('mfaPending')).factors);
   case 'mfaStatus':return status();
   case 'mfaEnroll':{
    const setup=await api(action,data);
    if(!modal.open||!me)return;
    const manual='<details class="mfa-help"><summary>Use a setup key instead</summary><p>In your authenticator, add a time-based entry named '+esc(setup.name)+'. Save this key privately if you need to restore it later.</p><code class="mfa-key"></code></details>';
    openEditor(heading+'<h2>Connect your authenticator</h2><p>Scan this QR code in your authenticator app. On the same phone, use the setup key below.</p>'+
     '<img class="mfa-qr" width="210" height="210" alt="Private authenticator setup QR code">'+manual+
     '<p class="mfa-warn">Keep the key private. Save it in a secure place separate from your phone, or add a backup device after setup.</p>'+
     form('mfaConfirm',challenge([]),'Verify and enable',setup.id)+'</div>');
    $('.mfa-key').textContent=setup.secret;
    $('.mfa-qr').src=setup.qr;
    modal.scrollTop=0;return;
   }
   case 'mfaConfirm':{
    await api(action,{factor:id,otp:data.otp});
    me.mfaVerified=true;
    openEditor(heading+'<h2>Two-factor authentication is on</h2><p>You’ll need a code the next time you sign in. Add a second authenticator if you haven’t saved a backup.</p>'+btn('mfaStatus','Manage authenticators','','primary')+'</div>');return;
   }
   case 'mfaRemoveView':{
    const {factors}=await api('mfaStatus'),target=factors.find(f=>f.id===id);
    if(!modal.open||!target)return;
    const last=factors.length===1;
    openEditor(heading+'<h2>'+(last?'Turn off two-factor authentication?':'Remove '+esc(target.name)+'?')+'</h2><p>'+
      (last?'This is your last authenticator. A password alone will allow sign-in. ':'Enter a code from either active authenticator. ')+
      'You’ll be signed out on all devices.</p>'+form('mfaRemove',challenge(factors),last?'Turn off and sign out':'Remove and sign out',id)+
      button('mfaStatus','Cancel')+'</div>');return;
   }
   case 'mfaRemove':
    await api(action,{...data,remove:id});gate();return notice('Authenticator removed. Sign in again to continue.');
   case 'mfaCancel':
    await api(action);return gate();
   case 'mfaLogin':{
    const result=await api(action,data);
    if(!result.signedIn)throw Error('Please sign in again.');
    if(result.founder)return location.replace('/founder/');
    try{return await start();}catch(e){return startupError(e);}
   }
  }
 }
 return {prompt,act:actMfa,challenge};
})();
