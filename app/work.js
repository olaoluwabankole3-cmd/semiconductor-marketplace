'use strict';
const $=s=>document.querySelector(s), view=$('#view'), nav=$('nav'), account=$('#account'), modal=$('dialog');
const sectionLabels={Home:'Engineering feed',Companies:'Organization directory',Saved:'Personal library',Network:'Engineering directory',Marketplace:'Design exchange',Academy:'Technical learning',Careers:'Engineering roles',Industry:'Supply chain',Inbox:'Correspondence',Profile:'Engineering profile'};
const sections={
 Settings:'Workspace preferences',
 Home:'Recent activity across the semiconductor community.',
 Companies:'Browse member-managed company pages and their listings.',
 Saved:'Return to saved designs, learning resources and opportunities.',
 Network:'Find engineers, educators and potential collaborators.',
 Marketplace:'Explore design briefs, reusable IP and engineering services.',
 Academy:'Browse learning resources and courses shared by members.',
 Careers:'Discover roles in chip design, verification and manufacturing.',
 Industry:'Find fabrication, packaging, testing and supply partners.',
 Inbox:'Private messages, listing responses and projects.',
 Profile:'Your professional identity and technical portfolio.'
};
const options={Home:['Post'],Marketplace:['Request','Service','IP'],Profile:['Portfolio'],Academy:['Academy'],Industry:['Industry'],Careers:['Careers']};
const esc=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const btn=(action,label,id='',cls='')=>`<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const field=(name,label,max,min=0,value='',type='text')=> {
 const attrs=`name="${name}" maxlength="${max}" minlength="${min}" ${min?'required':''}`;
 return `<label>${label}${type==='area'?`<textarea ${attrs}>${esc(value)}</textarea>`:`<input ${attrs} type="${type}" value="${esc(value)}">`}</label>`;
};
const form=(action,body,label,id='')=>`<form method="post" data-action="${action}" data-id="${esc(id)}">${body}<button class="primary">${label}</button></form>`;
let me,section='Home',offset=0,person,busy=false;
function notice(s){
 const node=modal.open?$('[role=alert]'):(document.getElementById?.('access-note')||$('#status'));
 node.textContent=s;
 if(s&&node.id==='access-note'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
  const form=node.parentElement?.querySelector('form:has(button:disabled)')||node.parentElement?.querySelector('form');
  form?.animate?.([0,-6,5,-3,2,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:320});
 }
 if(s)node.scrollIntoView?.({block:'nearest'});
}
const tour=typeof window.sampleWorkspace==='function'||(typeof location!=='undefined'&&location.pathname.startsWith('/tour/'));
const confirmations={
 historySave:'Profile updated.',historyDelete:'Record removed.',projectEdit:'Project updated.',profile:'Profile saved.',company:'Company page saved.',publish:'Published to SAGE.',save:'Saved.',track:'Saved items updated.',
 reply:'Sent. Continue the conversation in Inbox.',message:'Reply sent.',comment:'Comment posted.',removeComment:'Comment removed.',
 reportEntry:'Report sent. Check Help for a reply.',request:'Request received. Check Help for a reply.',stage:'Stage updated.',project:'Project updated.',withdraw:'Response withdrawn.',
 remove:'Listing removed.',close:'Listing closed.',reopen:'Listing reopened.',library:'Resource list updated.',reviewCompany:'Review updated.'
};
let confirmationTimer,pendingConfirmation='';
function showConfirmation(text){
 const target=$(modal.open?'#sheet-confirmation':'#confirmation');
 if(!target)return;
 target.textContent=text;
 clearTimeout(confirmationTimer);
 confirmationTimer=setTimeout(()=>{target.textContent='';},3500);
}
async function api(action,data={}){
 const result=await requestData(action,data);
 if(!tour&&['login','register','recover','logout','logoutAll','replaceCode','mfaLogin','mfaConfirm','mfaRemove'].includes(action))window.sageSession?.();
 const message=action==='direct'?({send:'Message sent.',block:'Member blocked.',unblock:'Member unblocked.'})[data.mode]:confirmations[action];
 if(message)pendingConfirmation=(tour?'Practice · ':'')+message;
 return result;
}
async function requestData(action,data={},retried=false){
 if(tour){if(!window.sampleWorkspace)throw Error('Tour unavailable. Reload to try again.');return window.sampleWorkspace(action,data);}
 // A disconnected socket may fail before any HTTP status arrives.
 // Never replay writes or a request that has already timed out.
 const canRetry=!retried&&action==='state';
 const retry=async()=>{
  await new Promise(resolve=>setTimeout(resolve,450+Math.random()*450));
  return requestData(action,data,true);
 };
 const connectionError=()=>action==='login'
  ?Object.assign(Error('We lost the connection during sign-in. Check your connection and try again.'),{status:503})
  :Error('Could not confirm the request. Check your connection and refresh before sending it again.');
 let r;
 try{
  r=await fetch('/api/member',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data}),cache:'no-store',priority:action==='browse'||action==='storyThreads'?'high':'auto',signal:AbortSignal.timeout(25000)});
 }catch(error){
  if(canRetry&&error.name==='TypeError')return retry();
  throw connectionError();
 }
 const body=await r.json().catch(()=>null);
 if(canRetry&&[502,503,504].includes(r.status)&&!body?.readExhausted)return retry();
 if(action==='login'&&r.status>=500)
  throw Object.assign(Error('Sign-in is temporarily unavailable. Try again in a moment. You don’t need to reset your password.'),{status:503});
 if(action==='login'&&r.status===429)
  throw Object.assign(Error('Too many sign-in attempts. Please wait before trying again.'),{status:429,retryAfter:body?.retryAfter});
 if(!body)throw connectionError();
 if(!r.ok){
   if(r.status===401&&action!=='login'){cohort=body.cohort===true;emailCodes=body.emailCodes===true;googleAuth=body.googleAuth===true;gate();}
   throw Object.assign(Error(body.message||'Please try again.'),{emailCodes:body.emailCodes,retryAfter:body.retryAfter,status:r.status,localSignOut:body.localSignOut===true});
 }
 return body;
}
const goals={
 Explore:['Meet the community','Network','Explore member profiles','tab'],
 Design:['Show my engineering work','Profile','Add a portfolio project','quick'],
 Source:['Find a design partner','Marketplace','Post a design brief','quick'],
 Learn:['Learn chip design','Academy','Browse learning resources','tab'],
 Teach:['Share a course','Academy','Share a learning resource','quick'],
 Hire:['Recruit an engineer','Careers','Post an opening','quick'],
 Careers:['Find a job','Careers','Explore careers','tab'],
 Supply:['Offer industry services','Companies','Create a company page','companyEditor']
};
let emailCodes=false,cohort=false,googleAuth=false;
const mailWaits=new Map();
let mailTick;
// Keep a single native field for autofill, paste, keyboard navigation and screen readers.
function mountDigits(input){
 if(!input?.parentNode||input.closest('.otp-track'))return;
 const track=document.createElement('span');
 track.className='otp-track';
 const row=document.createElement('span');
 row.className='otp-slots';row.setAttribute('aria-hidden','true');
 const cells=Array.from({length:8},()=>row.appendChild(document.createElement('span')));
 input.before(track);track.append(input,row);
 const sync=()=>{
  const value=input.value,focused=document.activeElement===input;
  cells.forEach((cell,i)=>{
   const digit=value[i]||'';
   if(cell.textContent!==digit){
    cell.textContent=digit;
    if(digit&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
     cell.animate?.([{transform:'translateY(4px) scale(.97)',opacity:.4},{transform:'none',opacity:1}],{duration:155,easing:'ease-out'});
   }
   const start=input.selectionStart??value.length,end=input.selectionEnd??start;
   cell.classList.toggle('here',focused&&(start===end?i===Math.min(start,7):i>=start&&i<end));
  });
  track.classList.toggle('filled',value.length===8);
  const screen=input.closest('.access-screen');
  if(screen?.classList.contains('code-step')&&value.length===8){
   screen.classList.remove('code-step');
   screen.querySelector('#access-password')?.focus();
  }
 };
 input.addEventListener('paste',event=>{
  const text=event.clipboardData?.getData('text');
  if(!text)return;
  event.preventDefault();
  const digits=text.replace(/[\s-]/g,'');
  if(!/^\d{1,8}$/.test(digits))return;
  if(digits.length===8)input.value=digits;
  else input.setRangeText(digits, input.selectionStart,input.selectionEnd,'end');
  input.dispatchEvent(new Event('input',{bubbles:true}));
 });
 input.addEventListener('input',()=>{
  const cleaned=input.value.replace(/\D/g,'').slice(0,8);
  if(cleaned!==input.value)input.value=cleaned;
  sync();
 });
 input.addEventListener('click',event=>{
  if(event.detail){
   const i=cells.findIndex(c=>event.clientX<c.getBoundingClientRect().right);
   const pos=Math.min(i<0?8:i,input.value.length);
   input.setSelectionRange(pos,Math.min(input.value.length,pos+1));
  }
  sync();
 });
 for(const ev of ['focus','blur','keyup','select','change','selectionchange'])input.addEventListener(ev,sync);
 input.refreshDigits=sync;sync();
}
function renderMailWait(){
 if(mailTick)clearTimeout(mailTick);
 const button=$('#mail-check button[data-action=sendCode]');
 if(!button||!button.isConnected)return;
 mountDigits($('input[name=emailCode]'));
 const address=$('input[name=username]').value.trim().toLowerCase();
 const state=mailWaits.get(button.dataset?.id==='enroll'?'enroll:'+address:address);
 const seconds=Math.max(0,Math.ceil(((state?.until||0)-Date.now())/1000));
 const status=$('#delivery');
 const message=state?.message||'';
 if(status.textContent!==message)status.textContent=message;
 status.classList.toggle('mail-error',!!state?.error);
 button.disabled=!!state?.sending||seconds>0;
 const time=seconds<60?seconds+'s':Math.floor(seconds/60)+'m '+String(seconds%60).padStart(2,'0')+'s';
 button.textContent=state?.sending?'Requesting code…':seconds?'Resend in '+time:state?'Resend code':'Email me a code';
 if(seconds)mailTick=setTimeout(renderMailWait,500);
}
async function requestMailCode(purpose){
 const field=$('input[name=username]');
 const address=field.value.trim().toLowerCase();
 const enrolling=purpose==='enroll';
 const key=enrolling?'enroll:'+address:address;
 const state=mailWaits.get(key);
 if(state?.sending||state?.until>Date.now())return renderMailWait();
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)){
  $('#delivery').textContent='Enter a complete email address first.';
  field.focus();return;
 }
 const password=enrolling?$('#mail-password'):null;
 if(enrolling&&!password.value){
  $('#delivery').textContent='Enter your current password to request a code.';
  password.focus();return;
 }
 mailWaits.set(key,{sending:true,message:'Requesting your code…'});
 renderMailWait();
 try{
  const extra=enrolling&&me?.mfaVerified?{otp:$('#mail-check [name=otp]')?.value,factor:$('#mail-check [name=factor]')?.value}:{};
  const result=enrolling?await api('enrollMailbox',{username:address,password:password.value,...extra}):await api('sendCode',{username:address,purpose});
  if(enrolling&&field.isConnected&&field.value.trim().toLowerCase()===address){
   password.value='';
   if($('#mail-check [name=otp]'))$('#mail-check [name=otp]').value='';
   $('#mail-otp').focus();
  }
  if(field.isConnected&&field.value.trim().toLowerCase()===address){
   const otp=$('input[name=emailCode]');
   if(!enrolling&&!otp.disabled){
    const screen=otp.closest('.access-screen');
    const box=otp.closest('#mail-check');
    if(screen&&box){
     let intro=box.querySelector('.code-intro');
     if(!intro){
      intro=document.createElement('div');intro.className='code-intro';
      intro.innerHTML='<span class="section-index">Email verification</span><h2>Enter the code</h2><p>'+
       (purpose==='register'?'If this email is new to SAGE, look for an eight-digit code at':'Check for an eight-digit code at')+
       ' <strong></strong></p><button type="button">Change address</button>';
      intro.querySelector('button').onclick=()=>{screen.classList.remove('code-step');field.focus()};
      box.prepend(intro);
     }
     intro.querySelector('strong').textContent=address;
     screen.classList.add('code-step');
    }
   }
   otp.value='';otp.refreshDigits?.();otp.focus();
  }
  mailWaits.set(key,{message:result.message,until:Date.now()+(result.retryAfter||30)*1000});
 }catch(e){
  mailWaits.set(key,{error:true,message:e.message,until:Date.now()+(e.retryAfter||(enrolling?0:30))*1000});
 }finally{renderMailWait();}
}
function toggleEmailFields(){
 const box=$('#mail-check');
 if(!box)return;
 const byEmail=$('input[name=username]').value.includes('@');
 const backup=$('input[name=code]');
 const method=$('#recovery-method');
 const useEmail=byEmail&&method?.value!=='private';
 if(method&&$('#method-label'))$('#method-label').hidden=!byEmail;
 box.hidden=!useEmail;
 renderMailWait();
 const otp=$('input[name=emailCode]');
 otp.disabled=!useEmail;
 otp.required=useEmail;
 if(backup){
  backup.required=!useEmail;backup.disabled=useEmail;
  if($('#private-reset'))$('#private-reset').hidden=useEmail;
 }
}
// Persist only the interrupted sign-out flag, never account data or drafts.
function signOutPending(value){
 if(tour)return false;
 try{
  const key='sage:retry-sign-out';
  if(value===true)sessionStorage.setItem(key,'1');
  if(value===false)sessionStorage.removeItem(key);
  return sessionStorage.getItem(key)==='1';
 }catch{return false;}
}
function accessFailure(signingOut){
 gate();
 document.title=(signingOut?'Sign-out not confirmed':'Unable to check your session')+' · SAGE';
 view.innerHTML='<section class="access-screen" data-screen="retry" role="alert"><h1 id="access-title">'+(signingOut?'Sign-out not confirmed':'Unable to check your session')+'</h1><p class="access-intro">'+
 (signingOut?'Your account may still be signed in on this device. Reconnect and retry before leaving it unattended.':'Check your connection and retry to open your workspace.')+
 '</p>'+btn(signingOut?'logout':'retryStart',signingOut?'Retry sign-out':'Retry connection','','primary')+'</section>';
}
function gate(mode='login',address=''){
 window.identityJourney?.clear();
 commercialDrafts.clear();
 pendingSection=null;
 if(window.history?.state?.sageSection==='Settings')history.replaceState(null,'','/app/');
 else if(window.history?.state?.sageSection)history.replaceState(null,'');
 if(typeof intelligenceUI!=='undefined')intelligenceUI.clear();
 if(typeof teamUI!=='undefined')teamUI.clear();
 if(typeof missionUI!=='undefined')missionUI.clear();
 if(mode===true)mode='activate';
 if(!mode)mode='login';
 stopInbox();visiblePeers=[];promptHidden=false;threadRows=[];feedRows=[];profileHistory=[];currentBrief=null;center={};discussionId=null;drafts.clear();replyDrafts.clear();document.title=baseTitle;
 mailWaits.clear();modal.close();$('#editor').innerHTML='';filters={};me=null;person=null;account.innerHTML=nav.innerHTML='';section='Home';offset=0;
 const register=mode==='register',recover=mode==='recover',legacy=mode==='activate',login=mode==='login';
 const guided=register&&!tour&&window.identityJourney;
 const [heading,description,label]={
   register:['Join SAGE',cohort?'Use a single-use invitation from the founder.':invitedGoal==='Explore'?'Create your semiconductor network profile.':roleNotes[invitedGoal],'Create account'],
   recover:['Recover account',emailCodes?'Use your email for a reset code, or enter your username and private recovery code.':'Use your email or username and saved recovery code to choose a new password. You’ll get a replacement code.','Reset password'],
   activate:['Activate invitation','Use the email approved by the founder and a password of at least 12 characters.','Confirm by email'],
   login:['Sign in',supportRequested?'Sign in to open Help and privacy.':'Sign in to your SAGE workspace.','Sign in']
 }[mode];
 const identityInput=login?field('email','Email or username',254,3):legacy?field('email','Email',254,3,'','email'):guided?field('username','Email address',254,3,'','email'):field('username','Email or username',254,3);
 const identityHint=guided||legacy?'Enter your email address':'Enter your email or username';
 const identity=identityInput.replace('<input ','<input placeholder="'+identityHint+'" autocapitalize="none" spellcheck="false" autocomplete="username" ');
 const method=emailCodes&&recover?'<label id="method-label" hidden>Recovery method<select id="recovery-method"><option value="email">8-digit email code</option><option value="private">Private recovery code</option></select></label>':'';
 const mailbox=emailCodes&&(register||recover)?'<div id="mail-check" hidden><p class="hint">'+(register?'Verify this address to join.':'Use your verified sign-in email.')+'</p>'+'<p class="hint">The code expires in 10 minutes.</p>'+btn('sendCode','Email me a code',mode)+'<p id="delivery" role="status" aria-atomic="true"></p><label>8-digit email code<input name="emailCode" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" disabled></label>'+
  (register?'<div class="signup-account-help"><p>Already have a SAGE account?</p>'+
   '<div>'+btn('gate','Sign in','signup-email')+btn('recoverView','Forgot password?','signup-email')+'</div></div>':'')+'</div>':'';
 const invitation=register&&cohort?'<label>One-time invitation code<input name="invitation" type="password" autocomplete="off" required minlength="32" maxlength="32"></label><p class="hint">Keep the invitation code private. It expires seven days after issue.</p>':'';
 const confirm=register?'<label class="consent"><input type="checkbox" name="accepted" required><span>My profile and listings will be visible to members. I’ve read the <a href="/app/privacy.html" target="_blank" rel="noopener">data notice ↗</a>.</span></label>':'';
 const password=`<div class="password-block"><div class="password-line"><label for="access-password">${login?'Password':'New password'}</label>${login?btn('recoverView','Forgot password?'):''}</div>
 <div class="password-entry"><input id="access-password" name="password" placeholder="${login?'Enter your password':'Enter a new password'}" type="password" autocomplete="${login?'current-password':'new-password'}" required minlength="${login?1:12}" maxlength="${login?256:72}"${login?'':' aria-describedby="password-tip"'}><button class="reveal-password" type="button" aria-label="Show password" aria-pressed="false" aria-controls="access-password"></button></div>
 ${login?'':'<p id="password-tip" class="hint">At least 12 characters. Use a unique passphrase.</p>'}</div>`;
 const backup=recover?'<div id="private-reset">'+field('code','Private recovery code',64,40)+'<p class="hint">Enter all 40 characters, with or without dashes.</p></div>':'';
 const fallback=register&&!emailCodes?'<p class="hint">Your email stays private. We don’t verify it or send reset emails. Save your private recovery code.</p>':'';
 const back=login?'':btn('gate','Back to sign in',recover?'recovery-user':'','access-back');
 const googleAccess=!tour&&!cohort&&googleAuth&&(login||register)?
  '<div class="google-access"><p>or</p>'+form('googleStart',register?'':'<label class="consent"><input type="checkbox" name="accepted" required><span>If I’m joining SAGE, my profile and listings will be visible to members. I’ve read the <a href="/app/privacy.html" target="_blank" rel="noopener">data notice ↗</a>.</span></label>',login?'Sign in with Google':'Continue with Google')+'</div>':'';
 document.title=heading+' · SAGE';
 view.innerHTML=`<section class="access-screen" data-screen="${mode}" aria-labelledby="access-title">
 ${back}${login?'':'<span class="section-index">Member access</span>'}<h1 id="access-title" tabindex="-1">${login?"Welcome back":heading}</h1><p class="access-intro">${esc(description)}</p>
 <p id="access-note" role="status" aria-live="polite"></p>
 ${form(mode,invitation+identity+method+mailbox+fallback+backup+password+confirm,label)}
 ${googleAccess}
 ${recover?'<details><summary>Lost your private code?</summary><p>'+(emailCodes?'Use email recovery if you verified your address. ':'')+'If you know your password, sign in and open Help → Account security to replace your code. '+(emailCodes?'Without either option, we cannot restore access.':'If you’ve lost both your password and private code, we can’t restore access to this account.')+'</p></details>':''}
 ${login?'<div class="access-join">'+(cohort?'Have an invitation? ':'New to SAGE? ')+btn('signup','Create an account')+'</div>':''}
 <div class="access-links">${cohort?'':'<a href="/tour/">Explore the demo ↗</a>'}<a href="/app/privacy.html">Privacy policy</a></div></section>`;
 document.getElementById?.('access-title')?.focus({preventScroll:true});
 const user=$('input[name=email], input[name=username]');
 user.autocomplete='username';user.autocapitalize='none';user.spellcheck=false;
 if(address)$(login?'input[name=email]':'input[name=username]').value=address;
 $('#access-password').autocomplete=login?'current-password':'new-password';
 if(recover){
   const input=$('input[name=code]');
   input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';
   input.placeholder='Enter your private code';
 }
 if(emailCodes&&(register||recover))toggleEmailFields();
 if(guided)window.identityJourney.registration();
 if(register&&googleAccess)$('.access-intro').textContent='Create your account with email or Google.';
 window.scrollTo(0,0);
}
function saveCode(result,name,rotated=false){
 document.title='Recovery code · SAGE';
 view.innerHTML=`<div class="access-screen access-save" data-screen="saved"><small>Account security</small><h1 id="access-title">Save your recovery code</h1><p id="access-note" role="status"></p>
 ${rotated&&name?'<p><strong>Your password has been reset.</strong></p>':''}
 ${result.mfaRequired?'<p>Save your new password recovery code, then verify your sign-in with your authenticator.</p>':name&&!result.signedIn?'<p>Automatic sign-in didn’t finish. Save this code, then sign in with your '+(rotated?'new ':'')+'password.</p>':''}
 ${rotated?'<p>Your previous recovery code has expired. Older sessions can no longer access SAGE.</p>':''}
 ${name?'<p>Account <strong class="identity">'+(name.includes('@')?'':'@')+esc(name.toLowerCase().trim())+'</strong></p>':''}
 <p>Keep this code in a password manager. It appears only once. Anyone who has it and your email or username can reset your password.</p>
 ${result.mailboxVerified===false?'<p role="alert">Email recovery could not be enabled. Keep this private code and verify your email later in Help → Account security.</p>':''}
 <code id="recovery"></code>${btn('copyCode','Copy code')}<p role="status" id="copied"></p>
 ${form(result.mfaRequired?'mfaContinue':result.signedIn?'continueProfile':'toLogin','<label class="consent"><input type="checkbox" required> I’ve saved my private code.</label>',result.signedIn?'Continue':'Continue to sign in')}</div>`;
 $('#recovery').textContent=result.recovery;
 history.replaceState(null,'','/app/');
 window.scrollTo(0,0);
}
function goalsInput(current){
 return '<label>What brings you to SAGE?<select name="goal">'+Object.entries(goals).map(([k,[v]])=>`<option value="${k}" ${k===current?'selected':''}>${v}</option>`).join('')+'</select></label>';
}
function onboarding(){
 return `<div class="access-screen access-profile"><small>Member profile</small><h1>Introduce yourself</h1><p id="access-note" role="status"></p>
 <p>Anyone with a SAGE account can see your profile. A display name is fine. Keep personal contact details and confidential designs out of your profile.</p>`+
 form('profile',goalsInput(invitedGoal)+'<p id="goal-note" class="hint" aria-live="polite">'+roleNotes[invitedGoal]+'</p>'+field('name','Display name',80,2)+field('headline','Headline',120,3)+'<p class="hint">For example, “Student exploring digital design”</p>'+field('skills','Skills or interests',240,2)+skillOptions()+'<p class="hint">Separate topics with commas, such as RTL, FPGA, verification.</p>','Publish my profile →')+'</div>';
}
async function support(){
 const {items,mailStatus}=await api('requests');
 const mfaOption=me?.mfaAvailable&&!tour?'<div class="mfa-option">'+btn('mfaStatus','Two-factor authentication','','primary')+'<p>'+(me.mfaVerified?'On · Manage your authenticators.':'Add a verification code to your sign-in.')+'</p></div>':'';
 const recoveryOption=tour||me?.admin?'':mailStatus==='verified'?'<p role="status">Email recovery is enabled. Keep your private code as a backup.</p>':mailStatus==='unverified'?'<p>Verify your sign-in email so you can reset a forgotten password.</p>'+btn('verifyMailboxView','Enable email recovery','','primary'):'';
 const topics=['Account help','Data access','Delete my account','Report abuse','Feedback'];
 openEditor('<small>Member support</small><h2>Help & privacy</h2><p>Only you and the founder can view these requests. Return here for replies. Never share passwords or recovery codes.</p>'+
 form('request','<label>What do you need?<select name="topic">'+topics.map(t=>'<option>'+t+'</option>').join('')+'</select></label>'+field('message','Details (5 characters minimum)',1000,5,'','area'),'Send request')+
 '<details class="sessions"'+(mailStatus==='unverified'&&recoveryOption?' open':'')+'><summary>Account security</summary>' + mfaOption + (me?.googleAccount?'<p>You use Google to sign in. Manage your password and recovery options in your Google account.</p>':recoveryOption + (!tour&&!me.admin?'<p>Lost your private code? Confirm your password to replace it. This invalidates your previous code and older sessions.</p>'+btn('rotateView','Replace recovery code'):''))+'<p>Sign out on every device, including this one. Save any unfinished drafts first.</p>'+btn('logoutAll','Sign out everywhere')+'</details>'+
 '<p><a href="/app/privacy.html" target="_blank" rel="noopener">Member data notice ↗</a></p><h3>Recent requests</h3>'+
 (items.map(i=>`<article><small>${esc(i.topic)} · ${esc(i.status)}</small><p>${esc(i.message)}</p>${i.response?'<strong>Founder reply</strong><p>'+esc(i.response)+'</p>':''}</article>`).join('')||'<p>No requests yet.</p>'));
}
const covers=['wafer','die','engineering','fabrication','city'];
const face=p=>(p.photo?.startsWith('data:image/jpeg;base64,')?'<img loading="lazy" decoding="async" class="avatar" alt="" src="'+esc(p.photo)+'">':avatar(p.name));
function follow(p){
 if(!p||p.id===me.uid)return '';
 return p.follows?.length?btn('unfollow','Unfollow',p.id):btn('follow','+ Follow',p.id);
}
function profilePreview(p){
 const cover=covers.includes(p.cover)?p.cover:'wafer';
 return '<div class="profile-preview cover-'+cover+'"><div id="portrait">'+face(p)+'</div><div><strong id="preview-name">'+esc(p.name)+'</strong><div id="preview-headline">'+esc(p.headline)+'</div></div></div>';
}
function appearance(p){
 return profilePreview(p)+'<label>Profile photo<input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label><p class="hint">Square crop · JPG, PNG or WebP up to 5 MB</p>'+
 (p.photo?'<label class="consent"><input type="checkbox" name="clear">Remove photo</label>':'')+
 '<label class="crop" hidden>Photo zoom<input type="range" name="zoom" min="100" max="220" value="100"></label>'+
 '<label>Cover image<select name="cover">'+covers.map(v=>'<option value="'+v+'" '+(p.cover===v?'selected':'')+'>'+v[0].toUpperCase()+v.slice(1)+'</option>').join('')+'</select></label>';
}
async function preparePhoto(data){
 const file=data.image,zoom=Math.max(1,Math.min(Number(data.zoom||100)/100,2.2));delete data.zoom;
 delete data.image;
 if(data.clear)data.photo='';
 if(!file?.size)return;
 if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Select a JPG, PNG or WebP under 5 MB.');
 const img=await createImageBitmap(file);
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=192;
 const edge=Math.min(img.width,img.height)/zoom;
 canvas.getContext('2d').drawImage(img,(img.width-edge)/2,(img.height-edge)/2,edge,edge,0,0,192,192);
 img.close();
 for(const q of [.83,.66,.42]){
   data.photo=canvas.toDataURL('image/jpeg',q);
   if(data.photo.length<=32768)return;
 }
 throw Error('Choose a smaller photo.');
}
const resources=[
 ['nand','Academy','Start here','Build a computer from logic gates','Nand2Tetris','Start with Boolean logic and build a small circuit. Record which inputs you used to check its output.','https://www.nand2tetris.org/course'],
 ['hdl','Academy','Digital design','Practice Verilog','HDLBits','Try a combinational logic exercise. Explain one failing test case in your portfolio.','https://hdlbits.01xz.net/wiki/Main_Page'],
 ['cocotb','Academy','Verification','Write a Python testbench','cocotb','Follow the quickstart and adapt a test to check a boundary condition.','https://docs.cocotb.org/en/stable/'],
 ['openroad','Academy','Physical design','Explore the route from RTL to layout','OpenROAD','Use the design documentation to trace synthesis, floorplanning, placement and routing.','https://openroad.readthedocs.io/en/latest/'],
 ['chips','Industry','Engineering news','Open hardware updates','CHIPS Alliance','Read project announcements and find an open hardware effort to follow.','https://www.chipsalliance.org/news/'],
 ['semi','Industry','Events','Find a semiconductor event','SEMI','Browse upcoming industry events and check dates, location and registration terms with the organizer.','https://www.semi.org/en/expositions-events/calendar'],
 ['riscv','Industry','Standards','Look up a RISC-V specification','RISC-V International','Check the relevant ISA or extension before writing a design brief.','https://riscv.org/specifications/ratified/'],
 ['arm','Careers','Employer directory','Explore roles at Arm','Arm','Search for a role in CPU design, verification or software and review the location requirements.','https://careers.arm.com/'],
 ['synopsys','Careers','Employer directory','Explore roles at Synopsys','Synopsys','Look for EDA or IP roles and compare required tools with your portfolio.','https://careers.synopsys.com/']
];
let center={};
const drafts=new Map(),baseTitle=document.title;
function suggestionRank(item,profile,library){
 const [key,area,...info]=item;
 const text=info.join(' ').toLowerCase();
 const tags=(profile.skills||'').toLowerCase().split(/[,;]+/).map(t=>t.trim()).filter(t=>t.length>1);
 const matches=tags.filter(t=>text.includes(t)).length;
 const preferred=({Careers:'Careers',Supply:'Industry',Source:'Industry',Hire:'Careers'})[profile.goal]||'Academy';
 return (area===preferred?4:0)+Math.min(matches,3)*3+(library?.[key]==='In progress'?7:0);
}
function homePicks(items,p,library){
 return items.filter(x=>library?.[x[0]]!=='Done').sort((a,b)=>suggestionRank(b,p,library)-suggestionRank(a,p,library)).slice(0,2);
}

function resourceShelf(){
 if(filters.shelf||filters.courses||filters.track_type||filters.track_mode||tour||filters.news||filters.explore||filters.latest||offset||filters.mine||filters.companyId||filters.entryId||filters.following)return '';
 const home=section==='Home',saved=section==='Saved';

 const query=(filters.search||'').trim().toLowerCase();
 const items=home?homePicks(resources,me.profile,center.library):resources.filter(([key,area,...text])=>(saved?center.library?.[key]:area===section)&&text.join(' ').toLowerCase().includes(query));
 if(!items.length||home&&query)return '';
 return '<section class="library"><div class="row"><h3>'+(saved?'Saved resources':home?'Picked for you':({Academy:'Digital design practice',Careers:'Employer directories',Industry:'Industry references'}[section]||'Editor’s picks'))+'</h3>'+
 (home?'<small>Based on your goal and skills</small>':'<small>External resources</small>')+'</div><div class="shelf resources-'+section+'">'+items.slice(0,home?2:items.length).map(([key,area,topic,title,source,note,url],position)=>{
   const status=center.library?.[key];
   const focus={arm:'CPU design & verification',synopsys:'EDA & semiconductor IP'};
   const sequence=section==='Academy'?'<span class="lesson-index">'+({nand:'01',hdl:'02',cocotb:'03',openroad:'04'}[key]||'')+'</span>':'';
   if(['Academy','Careers','Industry','Marketplace'].includes(section)){
    const tag=section==='Careers'?focus[key]||topic:topic
    return `<article class="resource-line directory-card"><a class="role-banner role-${position%4}" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><small>${esc(tag)}</small><h3>${esc(title)}</h3></a><p>${esc(note)}</p><div class="directory-actions">${external(url,esc(source))}${(status?'<form class="progress" data-action="library" data-id="'+key+'"><select name="status" aria-label="Progress for '+title+'">'+['Saved','In progress','Done','Remove'].map(s=>'<option '+(s===status?'selected':'')+'>'+s+'</option>').join('')+'</select><button>Update</button></form>':btn('bookmark','Save resource +',key))}</div></article>`
   }
   return '<article class="resource-line">'+sequence+'<small>'+(home?area+' · ':'')+(section==='Careers'?focus[key]||topic:topic)+'</small><h3>'+title+'</h3><details><summary>Overview</summary><p>'+note+'</p></details>'+external(url,source)+
   (status?'<form class="progress" data-action="library" data-id="'+key+'"><select name="status" aria-label="Progress for '+title+'">'+['Saved','In progress','Done','Remove'].map(s=>'<option '+(s===status?'selected':'')+'>'+s+'</option>').join('')+'</select><button>Update</button></form>':btn('bookmark','Save resource +',key))+'</article>';
 }).join('')+'</div></section>';
}
// Labels remain visible alongside the icons. Paths are fixed artwork.
const marks={
 Photo:'M3 4h18v16H3zM3 16l5-5 4 4 4-5 5 6M16 8h.1',
 Code:'M8 6l-6 6 6 6M16 6l6 6-6 6M14 3l-4 18',
 Ask:'M3 3h18v15H9l-6 4ZM9 8a3 3 0 1 1 4 3l-1 1m0 3h.01',
 Like:'M8 10l4-7q4 0 2 6h6q2 0 1 4l-2 7H8zM3 10h5v10H3z',
 Comment:'M3 4h18v13H9l-6 4Z',
 Repost:'M3 12V6h16m-4-4 4 4-4 4M21 12v6H5m4-4-4 4 4 4',
 Chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
 Home:'M3 10 12 3l9 7v10H15v-7H9v7H3Z',
 Network:'M15 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21a8 7 0 0 1 16 0M18 5q5 3 0 6M20 15q3 2 2 5',
 Inbox:'M3 5h18v14H3zM3 6l9 7 9-7',
 Profile:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0Z',
 Settings:'M10 3h4l.5 2 2 .9 2-.9 2 3.5-1.6 1.4v4.2l1.6 1.4-2 3.5-2-.9-2 .9-.5 2h-4l-.5-2-2-.9-2 .9-2-3.5 1.6-1.4V9.9L3.5 8.5l2-3.5 2 .9 2-.9z M15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0',
 More:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 Marketplace:'M3 10l2-6h14l2 6q-2 4-6 1-3 3-6 0-4 3-6-1M5 13v8h14v-8M10 21v-5h4v5',
 Academy:'M2 9l10-5 10 5-10 5zM6 12v5q6 5 12 0v-5M22 9v7',
 Careers:'M3 7h18v14H3zM9 7V3h6v4M3 12q9 5 18 0M12 13v3',
 Companies:'M4 21V3h10v18M14 10h6v11M2 21h20M8 8h2M8 12h2M8 16h2',
 Industry:'M3 21V9l6 4V9l6 4V4h4l2 17zM7 17h1M12 17h1M17 17h1',
 Saved:'M5 3h14v18l-7-5-7 5z',
 Activity:'M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 20q2 2 4 0',
 Search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'
};
const icon=key=>'<svg class="mobile-mark" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+marks[key]+'"/></svg>';
const badge=n=>n?'<span class="phone-badge" aria-hidden="true">'+(n>99?'99+':Number(n))+'</span>':'';
function navContent(key,count){
 const unread=key==='Inbox'?count:0;
 const label=key==='More'?'Explore':key==='Careers'?'Jobs':key;return icon(key)+'<span class="full-label">'+label+(unread?' · '+Number(unread):'')+'</span><span class="phone-only">'+(key==='Profile'?'Me':label)+'</span>'+badge(unread);
}
function navigation(key,count){
 return '<button type="button" class="'+(key==='More'?'all-menu':key===section?'active':'')+'" data-action="'+(key==='More'?'menu':'tab')+'" data-id="'+key+'"'+
 (key==='Inbox'?' aria-label="Inbox'+(count?' · '+Number(count)+' unread':'')+'"':'')+'>'+navContent(key,count)+'</button>';
}
function phoneAccount(count){
 return '<button class="global-find" type="button" data-action="findAll" aria-label="Search SAGE">'+icon('Search')+'<span>Search SAGE</span></button><button type="button" class="phone-only bell" data-action="updates" aria-label="Notifications'+(count?', '+count+' unread':'')+'">'+icon('Activity')+badge(count)+'</button>'+
 '<button type="button" class="phone-only profile-key" data-action="account" aria-label="Account menu">'+face(me.profile)+'</button>';
}
function unreadSummary(info){
 const events=(info.events||[]).filter(e=>e.fresh);
 const replies=events.filter(e=>['Reply','Comment'].includes(e.kind)).length;
 const direct=Number(info.dmUnread)||0;
 const parts=[];
 function add(n,label,plural=label+'s'){if(n>0)parts.push(n+' '+(n===1?label:plural));}
 add(direct,'direct chat');
 add(Math.max(0,(info.unread||0)-direct),'listing conversation');
 add(replies,'reply or comment','replies or comments');
 add((info.orgInvites||0)+(info.designInvites||0),'invitation');
 add(events.length-replies,'community update');
 return parts.join(' · ');
}
function returnStrip(){
 if(tour||!forYou()||filters.explore||offset)return '';
 const summary=unreadSummary(center);
 return '<div class="return-strip" '+(summary?'':'hidden')+'><button type="button" data-action="unreadActivity"><strong>Unread</strong><span>'+esc(summary)+'</span><b aria-hidden="true">→</b></button></div>';
}
function groupActivity(events){
 const groups=new Map();
 for(const event of events){
  const key=JSON.stringify([event.id,event.kind,!!event.fresh]);
  if(!groups.has(key))groups.set(key,{...event,total:1});
  else {
   const group=groups.get(key);
   group.total++;
   if(group.total<=3)group.name+=', '+event.name;
  }
 }
 return [...groups.values()];
}
function showTools(){
 if(!me?.profile)return;
 if(tour){account.innerHTML=btn('updates','Activity')+btn('restart','Reset tour')+phoneAccount(center.unread);return;}
 const strip=document.querySelector('.return-strip');
 const summaryText=strip?.querySelector?.('span');
 if(summaryText){
  const summary=unreadSummary(center);
  strip.hidden=!summary;summaryText.textContent=summary;
 }
 const newCount=(center.orgInvites||0)+(center.designInvites||0)+(center.events||[]).filter(e=>e.fresh).length+(center.unread||0);
 document.title=(newCount?'('+newCount+') ':'')+(section==='Settings'?'Settings · SAGE':baseTitle);
 const inbox=nav.querySelector?.('[data-id="Inbox"]');
 if(inbox){
  inbox.innerHTML=navContent('Inbox',center.unread);
  inbox.setAttribute?.('aria-label',center.unread?'Inbox · '+center.unread+' unread':'Inbox');
 }
 account.innerHTML=(me.admin?'<a href="/founder/">Founder dashboard</a>':'')+btn('updates','Activity'+(newCount?' · '+newCount:''))+btn('help','Help')+btn('logout','Sign out')+phoneAccount(newCount);
}
let checking=false,checkedAt=0;
async function checkActivity(){
 if(tour||document.hidden||modal.open||!me?.profile||busy||checking||Date.now()-checkedAt<30000)return;
 const user=me;
 checking=true;checkedAt=Date.now();
 try{
  const res=await fetch('/api/member',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"action":"updates","summary":true}',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(res.status===401&&me===user&&!busy&&!modal.open){gate();notice('Session expired. Sign in again.');return;}
  if(!res.ok)return;
  const info=await res.json();
  if(me!==user||busy||modal.open||document.hidden)return;
  center=info;showTools();
 }catch{}finally{checking=false;}
}
document.addEventListener('visibilitychange',checkActivity);
window.addEventListener('focus',checkActivity);
if(!tour&&typeof setInterval==='function')setInterval(checkActivity,90000);
function activityLabel(t){
 if(t.chosen){
  if(t.stage==='Completed')return 'Project complete';
  if(t.pending_review)return t.sent?'Awaiting review':'Review milestone '+(t.checkpoint+1);
  return t.sent?'Delivery due · milestone '+(t.checkpoint+1):'Awaiting delivery';
 }
 if(t.event==='new')return ({Request:'Project bid',Careers:'Job application',Industry:'Quote request'})[t.kind]||'Enquiry';
 if(t.stage!=='New')return stageLabel({...t,entries:{kind:t.kind}});
 return 'Conversation';
}
function activityPanel(unreadOnly=false){
 const events=center.events||[],threads=center.conversations||[];
 const show=item=>!unreadOnly||item.fresh;
 const line=(item,action,label,date)=>{
  const name=item.name||'SAGE'
  const mark=action==='thread'?'Careers':item.kind==='Like'?'Heart':'Inbox'
  return '<button type="button" class="activity-item notice-row '+(item.fresh?'fresh':'')+'" data-action="'+esc(action)+'" data-id="'+esc(item.id)+'"><span class="notice-face">'+avatar(name)+'<i>'+(mark==='Heart'?'♥':icon(mark))+'</i></span><span class="notice-body"><strong>'+esc(name)+'</strong> '+esc(action==='thread'?' · '+label:label.charAt(0).toLowerCase()+label.slice(1))+(item.total>1?' · '+item.total+' updates':'')+'<span>'+esc(item.title)+'</span><time>'+esc(stamp(date))+'</time></span>'+(item.fresh?'<i class="new-dot" aria-label="Unread"></i>':'')+'</button>'
 }
 const incoming=threads.filter(show).map(t=>line(t,'thread',activityLabel(t),t.activity_at)).join('');
 const labels={Review:'Reviewed your project',Endorsement:'Endorsed a project skill',Like:'Liked your post',Helpful:'Found your post helpful',Insightful:'Found your post insightful',Celebrate:'Celebrated your post',Reply:'Replied to your comment',Repost:'Reposted your post',Comment:'Commented on your post'};
 const social=groupActivity(events.filter(show)).map(e=>line(e,['Review','Endorsement'].includes(e.kind)?'repProject':e.kind==='Repost'?'openRepost':'openDiscussion',labels[e.kind]||'Reacted to your post',e.at_time)).join('');
 openEditor('<section class="notice-center"><h2>Notifications</h2><div class="feedtools">'+
 btn('activityFilter','Recent','all',unreadOnly?'':'selected')+btn('activityFilter','Unread','unread',unreadOnly?'selected':'')+
 btn('refreshActivity','Refresh',unreadOnly?'unread':'all')+'</div>'+
 (center.orgInvites?btn('orgHub','Team invitations · '+center.orgInvites,'','primary'):'')+
 (center.designInvites?btn('teamList','Project invitations · '+center.designInvites,'','primary'):'')+
 (center.dmUnread?btn('dmList',center.dmUnread+' unread direct '+(center.dmUnread===1?'conversation':'conversations')+' →','','primary'):'')+
 (social?'<h3>Community activity</h3>'+(events.some(e=>e.fresh)?btn('seen','Mark community activity as read',unreadOnly?'unread':'all'):'')+social:'')+
 (incoming?'<h3>Listing conversations</h3>'+incoming:'')+
 (!incoming&&!social&&!center.dmUnread&&!center.designInvites&&!center.orgInvites&&!center.unread?
  '<p>'+(unreadOnly?'You’re caught up.':'Replies, reactions and invitations will appear here.')+'</p>':'')+
 btn('openInbox',center.unread?center.unread+' unread · Open inbox →':'Open inbox →')+'</section>');
}
async function updates(unreadOnly=false){
 center=await api('updates');showTools();activityPanel(unreadOnly);
}
const roleNotes={
 Explore:'Tell the community what you want to explore and find people with similar interests.',
 Source:'Describe the result you need, then compare private proposals in your inbox.',
 Design:'Share one project, your contribution and the evidence behind your results.',
 Learn:'Save an exercise in Academy and update your progress in Saved.',
 Teach:'Link a public lesson and describe the skill a learner will practice.',
 Supply:'Add a company page, then publish a service or supplier listing under its name.',
 Hire:'Create a job listing with a public application link and role requirements.',
 Careers:'Browse external career pages or track member opportunities in Saved.'
};
function initialGoal(){
 const role=typeof location==='undefined'?'':new URLSearchParams(location.search).get('role');
 return Object.hasOwn(goals,role)?role:'Explore';
}
let invitedGoal=initialGoal();
const studyTasks={
 Source:['Marketplace','Find a supplier','Open Suppliers and filter by a technical area. Can you tell what a supplier delivers and how to contact them? Stop before sending a message.'],
 Design:['Profile','Build a portfolio entry','Open Add project and enter a sample title and your contribution. Check what else the editor asks for, then close without publishing.'],
 Teach:['Academy','Draft a lesson','Open the course editor. Find where to set the level, prerequisites and first lesson. Close without publishing.'],
 Learn:['Academy','Choose an exercise','Find a learning resource, save it and check that you can find it again in Saved. You can remove it afterward.'],
 Supply:['Industry','Describe a capability','Open List supplier and find where to specify capacity, region and order minimum. Close without publishing.'],
 Careers:['Careers','Find a remote role','Filter for remote work. Check how to save a role and where to track applications. Do not submit an application.'],
 Hire:['Careers','Draft a role','Open Post role. Locate the workplace and compensation fields and check how candidates would apply. Close without publishing.'],
 Explore:['Network','Find a peer','Search for a semiconductor specialty. Open a profile and find how to start a conversation. Stop before sending anything.']
};
let studyKey=!tour&&typeof location!=='undefined'?new URLSearchParams((location.hash||'').slice(1)).get('study'):null;
function studyBar(){
 if(tour||!me?.profile||me.admin)return '';
 const current=me.study;
 if(!current?.active&&!studyKey)return '';
 const label=current?.active?(current.outcome?'Response saved':studyTasks[current.track][1]):'Optional founding member study';
 return '<div class="study-bar"><span>'+esc(label)+'</span>'+btn('studyOpen',current?.active?(current.outcome?'Review response':'Task & feedback'):'View invitation')+'</div>';
}
function studyPanel(){
 const state=me.study;
 if(!state?.active){
  if(!studyKey)return;
  const role=Object.hasOwn(studyTasks,invitedGoal)&&invitedGoal!=='Explore'?invitedGoal:me.profile.goal;
  openEditor('<small>Founding member study</small><h2>Try one task</h2><p>Choose a task, try it in SAGE and tell us where you got stuck. You can use SAGE without joining.</p>'+
   '<p>Your task, device choice, rating and feedback are stored with your account. The founder sees answers without account names. Comments could identify you. Only group totals are prepared for investors. Withdraw here to remove your study record.</p>'+
   form('studyJoin','<label>Task'+choice('track','Task',Object.entries(studyTasks).map(([key,t])=>[key,t[1]]),role)+'</label>'+
   '<label class="consent"><input type="checkbox" name="consent" value="yes" required> I agree to participate and share my feedback as described.</label>','Join study')+btn('studyDismiss','Continue without joining'));
  return;
 }
 const [dest,title,note]=studyTasks[state.track];
 openEditor('<small>Founding member study · '+esc(dest)+'</small><h2>'+esc(title)+'</h2><p>'+esc(note)+'</p>'+
  btn('studyTry','Open '+dest+' →')+'<p>Return using Task & feedback above the page. If there are no matching listings, choose Blocked.</p>'+
  form('studyAnswer','<label>How far did you get?'+choice('outcome','Task result',[['','Choose a result'],'Completed','Partial','Blocked'],state.outcome)+'</label>'+
   '<div class="hub-pair"><label>Device'+choice('device','Device',[['','Choose device'],'Phone','Tablet','Computer'],state.device)+'</label>'+
   '<label>Ease of use'+choice('ease','Ease of use',[['','Choose rating'],['1','1 · Very difficult'],['2','2 · Difficult'],['3','3 · Neutral'],['4','4 · Easy'],['5','5 · Very easy']],String(state.ease))+'</label></div>'+
   field('note','What helped or got in the way? Leave out names, contact details and private designs.',600,0,state.note||'','area'),state.outcome?'Update feedback':'Save feedback')+
  '<details class="sessions"><summary>Leave study</summary><p>This removes your study answers. Your account and other SAGE activity stay intact.</p>'+btn('studyLeave','Withdraw and delete feedback')+'</details>');
 for(const el of document.querySelectorAll('dialog [data-action=studyAnswer] select'))el.required=true;
}

const stops=[
 ['Home','Community','Follow a designer or open a discussion on a brief.'],
 ['Marketplace','Find a brief','Send a sample proposal to the sensor interface team.'],
 ['Inbox','Manage a proposal','Select Sam’s lab review proposal and simulate delivery.'],
 ['Network','Discover people','Open Ravi’s profile to see his expertise.'],
 ['Companies','Meet suppliers','Browse Luma Ferry Labs and its listings.'],
 ['Academy','Track learning','Enroll in the timing workshop and complete a lesson.'],
 ['Careers','Track applications','Apply for the FPGA role with a fictional profile.'],
 ['Industry','Compare suppliers','Save both suppliers, then open Shortlist to compare production terms.'],
 ['Profile','Show your work','View the UART testbench or add a sample project.']
];
function guide(){
 const i=stops.findIndex(s=>s[0]===section);
 if(i===-1)return '';
 return '<div class="guide"><div><small>Tour '+(i+1)+' / '+stops.length+' · '+stops[i][1]+'</small><p>'+stops[i][2]+'</p></div>'+
 '<div class="tour-actions">'+btn('tourMap','Tour stops')+
 (i===stops.length-1?'<a href="/app/?join=1">Join SAGE →</a>':btn('tab','Next · '+stops[i+1][0]+' →',stops[i+1][0]))+'</div></div>';
}

function sidebar({firms,following}={}){
 const p=me.profile;
 const fields=['name','headline','skills','bio','location','availability','website','photo'];
 const score=Math.round(100*fields.filter(k=>p[k]).length/fields.length);
 const line=(action,id,title,note)=>'<button class="suggest" data-action="'+action+'" data-id="'+esc(id)+'"><b>'+esc(title)+'</b><span>'+esc(note)+'</span></button>';
 const [,dest,label]=goals[p.goal]||goals.Explore;
 return '<aside class="rail"><article><div class="by">'+face(p)+'<div><b>'+esc(p.name)+'</b><p>'+esc(p.headline)+'</p></div></div>'+
 '<div class="pulse">'+[['mine','Posts','published','Home'],['tab','Saved','saved','Saved'],['tab','Inbox','threads','Inbox']].map(([a,l,k,id])=>'<button data-action="'+a+'" data-id="'+id+'"><strong>'+(center[k]??0)+'</strong>'+l+'</button>').join('')+'</div>'+
 '<label>Profile completion · '+score+'%<progress max="100" value="'+score+'"></progress></label>'+btn('edit','Edit profile →')+'</article>'+
 '<article><small>For you</small>'+line('launch',dest,label,'Based on your goal')+
 btn('feed','Explore suggestions →','explore')+'</article>'+
 '<article><small>Network · Following '+(following||0)+'</small>'+
 btn('tab','Browse members →','Network')+'</article>'+
 '<article><small>Companies</small>'+(firms||[]).map(c=>line('companyPosts',c.id,c.name,c.specialty)).join('')+btn('tab','Company directory →','Companies')+'</article></aside>';
}
function postExtras(){
 return '<div class="attachments"><label>Image · JPG, PNG or WebP up to 5 MB<input name="attachment" type="file" accept="image/png,image/jpeg,image/webp"></label>'+
 '<div id="proof" hidden><img alt="Selected image preview">'+btn('clearAttachment','Remove image')+field('alt_text','Describe the image for screen readers',180)+'</div>'+
 '<details><summary>Add code or simulation output</summary>'+field('snippet','Technical excerpt · plain text',3000,0,'','area')+'</details></div>';
}
async function compressPost(file){
 if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a JPG, PNG or WebP up to 5 MB.');
 let img;
 try{
  img=await createImageBitmap(file);
  if(img.width*img.height>32000000)throw Error();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const edge of [1440,1100,840,640,480]){
   const scale=Math.min(1,edge/Math.max(img.width,img.height));
   canvas.width=Math.max(1,Math.round(img.width*scale));
   canvas.height=Math.max(1,Math.round(img.height*scale));
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(img,0,0,canvas.width,canvas.height);
   for(const q of [.87,.71,.55]){
    const url=canvas.toDataURL('image/jpeg',q);
    if(url.length<=120000&&url.startsWith('data:image/jpeg;base64,'))return url;
   }
  }
 }catch{}finally{img?.close();}
 throw Error('Could not prepare this image. Try a smaller JPG or PNG.');
}
function attachments(r){
 let result='';
 if(r.illustration?.startsWith('data:image/jpeg;base64,'))result+='<figure class="post-art"><img loading="lazy" decoding="async" alt="'+esc(r.alt_text)+'" src="'+esc(r.illustration)+'"></figure>';
 if(r.snippet)result+='<pre class="excerpt" tabindex="0"><code>'+esc(r.snippet)+'</code></pre>';
 if(r.repost_of){
  const o=r.context;
  result+=o&&!o.closed?'<blockquote class="original"><b>'+esc(o.companies?.name||o.profiles?.name)+'</b><h3>'+esc(o.title)+'</h3><p>'+esc(o.details.slice(0,240))+(o.details.length>240?'…':'')+'</p>'+btn('showPost','Open original →',r.repost_of)+'</blockquote>':'<p>Original post unavailable.</p>';
 }
 return result;
}
function postAction(action,label,id,mark,cls='',pressed){
 return '<button type="button"'+(pressed===undefined?'':' aria-pressed="'+pressed+'"')+' data-action="'+action+'" class="'+cls+'" data-id="'+esc(id)+'">'+icon(mark)+'<span>'+esc(label)+'</span></button>';
}
function reactions(r){
 const current=r.liked?.[0]?.reaction||(r.liked?.length?'Like':'');
 if(r.kind==='Post'&&!tour)return '<div class="member-like">'+postAction('togglePostLike',(current||'Like')+' · '+(r.appreciations?.[0]?.count||0),r.id,'Like',current?'reacted':'',Boolean(current))+'<button type="button" data-action="chooseReaction" data-id="'+esc(r.id)+'" aria-label="More reactions">⌄</button></div>';
 if(r.kind==='Post')return postAction('chooseReaction',(current||'Like')+' · '+(r.appreciations?.[0]?.count||0),r.id,'Like',current?'reacted':'');
 return btn('chooseReaction',(current||'React')+' · '+(r.appreciations?.[0]?.count||0),r.id,current?'reacted':'');
}
function discussionRows(rows){
 const ids=new Set(rows.map(r=>r.id)),children=new Map();
 for(const r of rows)if(ids.has(r.parent_id)){
   if(!children.has(r.parent_id))children.set(r.parent_id,[]);
   children.get(r.parent_id).push(r);
 }
 function show(r,depth){
  const quote=r.context?'<blockquote class="reply-to">'+esc(r.context.profiles.name)+' · '+esc(r.context.body.slice(0,95))+'</blockquote>':'';
  return '<article class="comment" data-depth="'+Math.min(depth,2)+'"><b>'+esc(r.profiles.name)+'</b><time>'+esc(stamp(r.created_at))+'</time>'+quote+'<p>'+esc(r.body)+'</p><div class="row">'+
   (r.entries.closed?'':btn('replyTo','Reply',r.id))+
   (r.author===me.uid||r.entries.owner===me.uid||me.admin?btn('removeComment','Remove comment',r.id):'')+'</div></article>'+
   (children.get(r.id)||[]).map(child=>show(child,depth+1)).join('');
 }
 return rows.filter(r=>!ids.has(r.parent_id)).map(r=>show(r,r.parent_id?1:0)).join('');
}
let threadRows=[],feedRows=[];

let discussionId;
async function comments(id,skip=0){
 const {rows,more}=await api('comments',{id,offset:skip});
 discussionId=id;threadRows=rows;
 openEditor('<small>Community discussion</small><h2>Comments</h2><p>Visible to all members. Keep confidential details out.</p>'+
 (rows[0]?.entries.closed?'':form('comment',field('message','Your comment',600,1,'','area'),'Post comment',id))+
 (discussionRows(rows)||'<p>Start the discussion.</p>')+
 (skip?btn('commentPage','← Newer',skip-10):'')+(more?btn('commentPage','Older →',skip+10):''));
}
function forYou(){
 return !filters.explore&&!filters.latest&&!filters.mine&&!filters.following&&!filters.news&&!filters.search&&!filters.entryId&&!filters.companyId;
}
function feedTools(){
 const active=filters.news?'news':filters.explore?'explore':filters.following?'following':filters.mine?'mine':filters.latest?'latest':forYou()?'all':'';
 const sections=[['all','For you'],['following','Following'],['latest','Latest'],...(tour?[]:[['news','SAGE Pulse']]),['explore','People']];
 return '<div class="feedtools discover-tabs" aria-label="Feed filters">'+sections.map(([key,name])=>btn('feed',name,key,key===active?'selected':'').replace('<button ','<button aria-pressed="'+(key===active)+'" ')).join('')+'<button type="button" class="phone-only" data-action="searchToggle" aria-label="Search activity" aria-expanded="'+Boolean(filters.search||filters.companyId||filters.entryId)+'">'+icon('Search')+'</button></div>';
}
const opportunities={Careers:'Job',Academy:'Learning',Industry:'Supplier',Service:'Service',Request:'Design brief',IP:'IP listing'};
function discovery(data={},compact=false){
 const people=(data?.people||[]).slice(0,compact?2:5);
 const picks=(data?.picks||[]).slice(0,compact?2:6);
 if(compact&&!people.length&&!picks.length)return '';
 const profiles=people.map(p=>'<div class="discover-row">'+avatar(p.name)+'<button type="button" class="destination" data-action="person" data-id="'+esc(p.id)+'"><b>'+esc(p.name)+'</b><span>'+esc(p.headline)+'</span><em>'+esc(p.reason||'Network suggestion')+'</em></button>'+follow(p)+'</div>').join('');
 const items=picks.map(p=>'<div class="discover-row">'+icon(p.kind==='Academy'?'Academy':p.kind==='Careers'?'Careers':'Marketplace')+'<button type="button" class="destination" data-action="showPost" data-id="'+esc(p.id)+'"><em>'+esc(opportunities[p.kind]||p.kind)+'</em><b>'+esc(p.title)+'</b>'+(p.reason?'<span>'+esc(p.reason)+'</span>':'')+'</button></div>').join('');
 const title=compact?'<div class="row"><h2>Discover</h2>'+btn('feed','See all →','explore')+'</div>':'<div class="row"><h2>Explore</h2><div>'+(tour?'':btn('intel','SAGE Intelligence'))+btn('mine','My posts')+btn('edit','Edit interests')+'</div>'+'</div><p>Suggestions use your skills, specialization and goal. Following someone gives their posts priority.</p>';
 return '<section class="discover">'+title+'<div class="discover-columns">'+
 (people.length||!compact?'<section><h3>People to follow</h3>'+(profiles||'<p>No new suggestions yet.</p>')+(compact?'':btn('tab','Browse network →','Network'))+'</section>':'')+
 (picks.length||!compact?'<section><h3>Open opportunities</h3>'+(items||'<p>New roles, projects and learning resources will appear here.</p>')+
 (compact?'':'<div class="discover-links">'+['Marketplace','Careers','Academy','Industry'].map(k=>btn('tab',k,k)).join('')+'</div>')+'</section>':'')+
 '</div></section>';
}
function stageTools(){
 const tabs='<div class="feedtools channels">'+btn('dmList','Direct'+(center.dmUnread?' · '+center.dmUnread:''),'',filters.direct?'selected':'')+
 btn('listings','Listings','',!filters.direct&&!filters.projects?'selected':'')+btn('projects','Projects','',filters.projects?'selected':'')+'</div>';
 if(filters.direct)return tabs+'<div class="chat-find"><input id="find-chat" type="search" placeholder="Search this page" aria-label="Search conversations on this page"><button type="button" id="only-new" aria-pressed="false">Unread</button></div><p hidden id="no-match" role="status">No matching chats on this page.</p>';

 if(filters.compare&&currentBrief)return tabs+compareTools();
 if(filters.projects)return tabs+'<form class="filters" data-action="projectFilter">'+choice('turn','Project status',[['','All projects'],['delivery','Awaiting delivery'],['review','Awaiting review'],['complete','Completed']],filters.turn)+'<button class="primary">Apply</button></form>';
 return tabs+(filters.entryId?'<strong>Responses to one listing</strong>':'')+'<form data-action="pipeline" class="filters"><label>Proposal stage</label><select aria-label="Proposal stage" name="stage"><option value="">All conversations</option>'+['New','Shortlisted','In progress','Completed','Declined'].map(s=>'<option '+(filters.stage===s?'selected':'')+'>'+s+'</option>').join('')+'</select><button class="primary">Apply</button>'+btn('listings','Reset')+'</form>';
}

function skillOptions(){
 return '<div class="skill-options">'+['RTL','Verilog','UVM','FPGA','Python','RISC-V','Physical design','Analog design'].map(s=>btn('skill','+ '+s,s)).join('')+'</div>';
}
const specialties=['Digital design','Verification','Analog & mixed signal','Physical design','FPGA','RF & microwave','Device engineering','Process & fabrication','Packaging & chiplets','Test & reliability','Embedded systems','Architecture','EDA & software','Photonics','Research & education','Product & business'];
const specialtySelect=(value='',search=false)=>'<select name="discipline" aria-label="Specialization"><option value="">'+(search?'All specializations':'Select a specialization')+'</option>'+specialties.map(v=>'<option '+(value===v?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select>';
let profileHistory=[];
function historyForm(type,item={}){
 const job=type==='Experience',year=new Date().getFullYear();
 const date=(key,label)=>'<label>'+label+'<input type="number" inputmode="numeric" name="'+key+'" min="1900" max="'+year+'" value="'+esc(item[key])+'" '+(key==='started'?'required':'')+'></label>';
 openEditor('<small>Member profile</small><h2>'+(item.id?'Edit ':'Add ')+type.toLowerCase()+'</h2><p>Visible to SAGE members. Leave the end year blank if ongoing.</p>'+
 form('historySave','<input type="hidden" name="category" value="'+type+'">'+
 field('position',job?'Job title':'Degree or program',100,2,item.position)+field('organization',job?'Company or organization':'School or institution',120,2,item.organization)+
 '<div class="years">'+date('started','Start year')+date('ended','End year')+'</div>'+
 field('description',job?'Responsibilities and results':'Focus and achievements',600,0,item.description,'area')+
 field('evidence','Supporting link (HTTPS, optional)',500,0,item.evidence,'url'),'Save '+type.toLowerCase(),item.id));
}
function timeline(type,own){
 const items=profileHistory.filter(r=>r.category===type);
 if(!own&&!items.length)return '';
 return '<section class="career-line"><div class="row"><h2>'+type+'</h2>'+(own?btn('historyAdd','Add '+type.toLowerCase(),type):'')+'</div>'+
 (items.map(r=>'<section class="milestone"><time>'+esc(r.started)+' – '+esc(r.ended||'Present')+'</time><h3>'+esc(r.position)+'</h3><b>'+esc(r.organization)+'</b>'+
 (r.description?'<p>'+esc(r.description)+'</p>':'')+external(r.evidence,'Supporting link')+
 (own?'<div>'+btn('historyEdit','Edit',r.id)+btn('historyDelete','Remove',r.id)+'</div>':'')+'</section>').join('')||
 '<p>'+(type==='Experience'?'Include internships, research placements or industry roles.':'Include a degree, certification program or technical training.')+'</p>')+'</section>';
}
function labActions(){
 if(tour||typeof missionUI==='undefined')return '';
 return missionUI.actions()+(me?.cohort?'':btn('teamList','Shared projects')+btn('orgHub','Engineering teams')+btn('intel','SAGE Intelligence'));
}
function reviewLink(r){return !tour&&r.kind==='Portfolio'&&!r.closed?btn('repProject','Peer reviews',r.id):'';}
function circuitKey(r){
 return !tour&&typeof missionUI!=='undefined'?missionUI.proofButton(r):'';
}
function professionalProfile(p,own,privateCards=''){
 return '<section class="profile-intro">'+(p.handle?'<strong>@'+esc(p.handle)+'</strong>':'')+
 (own&&!tour&&window.identityJourney?'<div class="setup-nudge">'+btn('setupEdit',p.handle?'Edit identity':'Complete identity →')+'</div>':'')+
 (p.discipline?'<strong>'+esc(p.discipline)+'</strong>':'')+
 '<p>'+esc([p.location,p.availability].filter(Boolean).join(' · '))+'</p>'+(p.bio?'<p>'+esc(p.bio)+'</p>':'')+
 (own?'':connectionReason(p))+chips(p.skills||'')+external(p.website,'Personal website')+
 (!tour&&typeof missionUI!=='undefined'?me?.cohort?'<details class="cohort-tools"><summary>Engineering tools</summary>'+(own?labActions():btn('passport','Silicon Passport',person))+'</details>':(own?(me.privateCircuits?'<div class="cohort-tools">'+missionUI.actions()+'</div><details class="secondary-tools"><summary>Team and account tools</summary>'+btn('teamList','Shared projects')+btn('orgHub','Engineering teams')+btn('intel','SAGE Intelligence')+btn('plans','Plans & access')+btn('repHistory','Engineering reputation',me.uid)+'</details>':labActions()+btn('plans','Plans & access')):btn('passport','Silicon Passport',person)+btn('teamChoose','Invite to project',person))+(own&&me.privateCircuits?'':btn('repHistory','Engineering reputation',own?me.uid:person)):'')+'</section>'+
 privateCards+'<div class="portfolio-title"><h2>'+(me?.cohort?'Private portfolio':'Technical portfolio')+'</h2>'+(own?btn('create',me.privateCircuits&&!me.cohort?'Add public project +':'Add project +','','primary'):'')+'</div>';
}
function projectForm(r={}){
 const edit=!!r.id;
 openEditor('<small>Technical portfolio</small><h2>'+(edit?'Edit project':'Add a project')+'</h2><p>'+(me.cohort?'This project starts private. Select reviewers in Silicon Passport after saving. ':me.privateCircuits?'Portfolio posts are visible to members. Use Missions for private Chip DNA circuits. ':'')+'Share only work you have permission to show. Leave out confidential layouts, code and client information.</p>'+
 (edit?'<p>Changes to project content will remove existing peer reviews and endorsements.</p>':'')+form(edit?'projectEdit':'publish','<input type="hidden" name="kind" value="Portfolio">'+
 field('title','Project title',120,4,r.title)+field('contribution','Your role or contribution',140,0,r.contribution)+
 field('details','What did you build? (at least 10 characters)',1600,10,r.details,'area')+
 field('tooling','Tools and technologies, separated by commas',180,0,r.tooling)+
 field('outcome','Results or lessons learned',400,0,r.outcome,'area')+
 ((edit||me.cohort)?field('snippet','Code or simulation output',3000,0,r.snippet,'area'):postExtras())+
 field('link','Project, paper or repository link (HTTPS)',500,0,r.link,'url'),edit?'Save project':me.cohort?'Save privately':'Publish project',r.id));
}
function projectTile(r){
 const own=me.uid===r.owner;
 const art=r.illustration?.startsWith('data:image/jpeg;base64,')?'<img loading="lazy" alt="'+esc(r.alt_text)+'" src="'+esc(r.illustration)+'">':'';
 return '<article class="project-tile">'+art+'<div class="project-info">'+
 '<small>'+esc(r.closed?'Closed':r.contribution||'Project')+'</small><h3>'+esc(r.title)+'</h3>'+
 (r.tooling?chips(r.tooling):'')+'<p>'+esc(r.details)+'</p>'+
 (r.outcome?'<p class="outcome"><b>Results</b> '+esc(r.outcome)+'</p>':'')+
 (r.snippet?'<details><summary>Code and output</summary><pre class="excerpt" tabindex="0"><code>'+esc(r.snippet)+'</code></pre></details>':'')+
 external(r.link,'Project link')+circuitKey(r)+reviewLink(r)+'<footer>'+reactions(r)+btn('comments','Discuss · '+(r.discussion?.[0]?.count||0),r.id)+
 (own?btn('projectEditor','Edit project',r.id)+listingActions(r,true):progress(r)+reportButton(r))+'</footer></div></article>';
}

function profileEditor(p={}){
 return `<small>Network / Member profile</small><h2>${p.name?'Edit profile':'Introduce yourself'}</h2><p>All members can see these details. Keep confidential project information private.</p>`+
 form('profile',appearance(p)+goalsInput(p.goal)+field('name','Display name',80,2,p.name)+field('headline','Professional headline',120,3,p.headline)+field('skills','Skills and tools',240,2,p.skills)+skillOptions()+'<label>Specialization'+specialtySelect(p.discipline)+'</label>'+field('location','Location (optional)',100,0,p.location)+field('availability','Availability or interests (optional)',80,0,p.availability)+field('website','Portfolio website (https://, optional)',500,0,p.website,'url')+field('bio','About you (optional)',800,0,p.bio,'area'),'Save profile');
}
// Keep unfinished forms in this session only. Separate bids, applications and enquiries.
const commercialDrafts=new Map();
function commercialKey(form){
 if(!form?.elements||!['reply','inquiry'].includes(form.dataset?.action))return;
 return [me?.uid,form.dataset.id,form.dataset.action,...Array.from(form.elements,x=>x.name)].join(':');
}
function openEditor(html){
 if(tour)html='<small>Practice mode · Sample data only</small><br>'+html;
 modal.scrollTop=0;
 $('#editor').innerHTML=html;
 const editorForm=$('#editor form');
 const saved=commercialDrafts.get(commercialKey(editorForm));
 if(saved)for(const [name,value] of saved)editorForm.elements.namedItem(name).value=value;
 $('[role=alert]').textContent='';if(!modal.open)modal.showModal();
 if(busy)lockConversation(true);
}
// Rendering a conversation can finish before its accompanying Inbox refresh.
// Keep the composer editable, but don't offer actions the busy guard would drop.
function lockConversation(wait){
 const editor=$('#editor');
 if(!editor?.querySelectorAll)return;
 const selector=wait?'form:is([data-action=message],[data-action=dmSend],[data-action=milestone],[data-action=stage]) button.primary:not(:disabled),button[data-action=award]:not(:disabled),button[data-action=downloadDelivery]:not(:disabled)':'button[data-busy-label]';
 for(const button of editor.querySelectorAll(selector)){
  if(wait){
   button.dataset.busyLabel=button.textContent;
   if(button.matches('form button'))button.textContent='Please wait…';
  }else{
   button.textContent=button.dataset.busyLabel;
   delete button.dataset.busyLabel;
  }
  button.disabled=wait;
 }
}
let filters={},page=0;
const units=['USD','NGN','EUR','GBP','INR'];
const areas=[...specialties.slice(0,14),'Other'];
const choice=(name,label,items,current='')=>'<select aria-label="'+esc(label)+'" name="'+name+'">'+items.map(v=>{
 const [key,text]=Array.isArray(v)?v:[v,v];return '<option value="'+esc(key)+'"'+(key===current?' selected':'')+'>'+esc(text)+'</option>';
}).join('')+'</select>';
const orderOptions=[['','Newest first'],['days','Shortest delivery'],['price','Lowest price by currency']];
// Fixed artwork for each workspace. None of these marks encode member data.
function workspaceMark(area){
 const drawings={
  Academy:'M3 12H23V26H3M23 12H29A7 7 0 0 1 29 26H23M36 19H47V31H63M3 40H14V34H25V40H36V34H47V40H63',
  Marketplace:'M22 10H46V36H22ZM27 16H41V30H27ZM5 8H12L18 14H22M5 23H22M5 38H12L18 32H22M46 14H51L57 8H63M46 23H63M46 32H51L57 38H63',
  Careers:'M4 40H18V30H32V20H46V10H62M4 34H12V24H26V14H40V4H62M36 38H54L62 30M59 27L65 33',
  Industry:'M4 13L33 3L62 13L33 23ZM4 20L33 30L62 20M4 27L33 37L62 27M4 34L33 44L62 34',
  Inbox:'M5 14H60L53 7M60 14L53 21M61 32H6L13 25M6 32L13 39M19 7H36M29 39H46',
  Network:'M4 5H18V17H4ZM4 29H18V41H4ZM47 17H61V29H47ZM18 11H26L32 17V23H47M18 35H26L32 29V23',
  Companies:'M4 39H62M9 39V16H24V39M24 39V6H43V39M43 39V22H57V39M29 13H38M29 20H38M29 27H38M14 23H19M14 30H19',
  Saved:'M8 8H58V17H8ZM12 17V39H54V17M27 23H39M18 4H48'
 };
 return drawings[area]?'<svg class="workspace-mark" aria-hidden="true" viewBox="0 0 68 48" fill="none" stroke="currentColor" stroke-width="1.6"><path d="'+drawings[area]+'"/></svg>':'';
}
function searchControls(advanced,active,reset){
 return '<button class="primary">Search</button><details '+(active?'open':'')+'><summary>Filters'+(active?' · Applied':'')+'</summary><div class="criteria">'+advanced+'<button class="primary">Apply filters</button></div></details>'+reset;
}
function marketSearch(){
 const types=[['','All'],['Request','Design briefs'],['Suppliers','Suppliers'],['Service','Services'],['IP','IP cores']];
 return '<div class="market-switch">'+types.map(([id,label])=>btn('marketType',label,id,(filters.category||'')===id?'selected':'')).join('')+'</div>'+
 '<form class="market-filters lookup" role="search" data-action="marketSearch"><input aria-label="Search marketplace" name="search" type="search" maxlength="64" placeholder="Search listings" value="'+esc(filters.search)+'">'+
 searchControls(choice('market_area','Technical area',[['','All technical areas'],...areas],filters.market_area)+choice('unit','Currency',[['','All currencies'],...units],filters.unit)+
 choice('sort','Sort listings',orderOptions,filters.sort)+
 '<label><input type="checkbox" name="firms" '+(filters.firms?'checked':'')+'> Company listings</label>'+
 '<label><input type="checkbox" name="mine" '+(filters.mine?'checked':'')+'> My listings</label>',
 filters.market_area||filters.unit||filters.mine||filters.firms||filters.sort,btn('tab','Reset','Marketplace'))+'</form>';
}
function createListing(){
 const kind=['Service','IP'].includes(filters.category)?filters.category:filters.category==='Suppliers'?'Service':'Request';
 openEditor('<small>Marketplace</small><h2>Create a listing</h2><p>Visible to SAGE members. Keep proprietary specifications, files and access details private.</p>'+
 form('publish',(me.company?'<label>Publish as'+choice('company','Publish as',[['no','My profile'],['yes',me.company.name]])+'</label>':'')+
 '<label>Listing type'+choice('kind','Listing type',[['Request','Design brief'],['Service','Engineering service'],['IP','IP core']],kind)+'</label>'+
 '<label>Technical area'+choice('market_area','Technical area',[['','Select an area'],...areas],filters.market_area)+'</label>'+
 field('title','Listing title',120,4)+field('details','Scope and requirements',1600,10,'','area')+
 field('deliverables','Deliverables and acceptance criteria',600,0,'','area')+
 '<div id="license-field">'+field('license_terms','Licensing model and restrictions',240)+'</div>'+
 '<div class="listing-quote"><label>Currency'+choice('price_unit','Currency',units,filters.unit)+'</label>'+
 '<label><span id="price-label">Budget</span><input type="number" name="guide_price" step="0.01" min="0.01" max="999999999.99" placeholder="Optional"></label>'+
 '<label>Delivery days<input name="lead_days" type="number" min="1" max="1095" placeholder="Optional"></label></div>'+
 '<p class="hint">Leave the price blank to negotiate. Agree on contracts, IP rights and payments separately.</p>'+
 field('link','Public project or product link (HTTPS, optional)',500,0,'','url'),'Publish listing'));
 updateListingKind(kind);
}
function updateListingKind(kind){
 const box=$('#license-field');if(!box)return;
 box.hidden=kind!=='IP';box.querySelector('input').disabled=box.hidden;
 $('#price-label').textContent=kind==='Request'?'Budget ceiling':'Starting price';
}
function money(unit,value){
 return esc(unit)+' '+Number(value).toLocaleString('en-US',{maximumFractionDigits:2});
}
function listingTerms(r){
 if(!r||!['Service','IP','Request'].includes(r.kind))return '';
 const brief=r.kind==='Request';
 return (r.deliverables?'<details class="scope"><summary>Deliverables</summary><p>'+esc(r.deliverables)+'</p></details>':'')+
 (r.license_terms?'<p><b>License</b> · '+esc(r.license_terms)+'</p>':'')+
  '<div class="listing-terms" role="group" aria-label="Listing terms">'+
 (r.market_area?'<span>'+esc(r.market_area)+'</span>':'')+
 '<strong>'+(r.guide_price?(brief?'Budget up to ':'From ')+money(r.price_unit,r.guide_price):(brief?'Budget open':'Ask for price'))+'</strong>'+
 (r.lead_days?'<span>Delivery · '+Number(r.lead_days)+(Number(r.lead_days)===1?' day':' days')+'</span>':'')+'</div>';
}
function projectState(p){
 if(!p.chosen)return '';
 const done=Number(p.checkpoint||0),total=p.plan.length,complete=done===total,buyer=p.entries.owner===me.uid;
 const deadline=p.selected_at?new Date(Date.parse(p.selected_at)+Number(p.days)*86400000):null;
 const next=complete?'Project complete':p.pending_review?(buyer?'Your turn · Review delivery':'Waiting for buyer review'):(buyer?'Waiting for delivery':'Your turn · Submit work');
 return '<section class="project-state"><b>'+next+'</b><progress aria-label="Approved milestones" value="'+done+'" max="'+total+'"></progress>'+
 '<span>'+done+' of '+total+' approved</span>'+
 (!complete&&deadline?'<span>Estimated target · '+esc(deadline.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}))+'</span>':'')+
 (complete?'':'<p>'+esc(p.plan[done])+'</p>')+'</section>';
}
let currentBrief=null;
function compareTools(){
 const b=currentBrief;
 return '<section class="compare-head"><small>Private · Buyer view</small><h2>'+esc(b.title)+'</h2>'+listingTerms({...b,kind:'Request'})+
 '<p>Prices are grouped by currency. Review the scope and milestones before selecting a proposal.</p>'+
 '<form class="filters" data-action="orderBids">'+choice('sort','Sort proposals',orderOptions,filters.sort)+
 '<label><input type="checkbox" name="shortlist" '+(filters.shortlist?'checked':'')+'> Shortlisted only</label><button class="primary">Apply</button></form></section>';
}
function comparison(p){
 const b=currentBrief,labels=[];
 if(b.guide_price&&p.currency===b.price_unit)labels.push(+p.amount>+b.guide_price?'Over budget':'Within budget');
 if(b.lead_days)labels.push(+p.days>+b.lead_days?'Beyond target':'Within target');
 return '<article class="bid-option"><div class="row">'+btn('person',p.profiles.name,p.sender)+'<small>'+esc(p.stage)+'</small></div><p>'+esc(p.profiles.headline)+'</p>'+
 amount(p)+'<b>'+labels.join(' · ')+'</b><ol>'+p.plan.map(step=>'<li>'+esc(step)+'</li>').join('')+'</ol><p>'+esc(p.message)+'</p>'+
 '<footer>'+(!b.assigned&&!b.closed&&['New','Shortlisted'].includes(p.stage)?btn('toggleShortlist',p.stage==='New'?'Shortlist':'Remove from shortlist',p.id):'')+btn('thread','Review proposal →',p.id,'primary')+'</footer></article>';
}

const trackOptions = {
 Academy:[['Beginner','Intermediate','Advanced'],['Under an hour','1–4 hours','5–10 hours','Over 10 hours']],
 Careers:[['Full-time','Part-time','Internship','Contract','Fellowship'],['Remote','Hybrid','On-site']],
 Industry:[['Fabrication','Packaging','Testing','Design','Equipment','Materials'],['Prototype','Pilot production','Volume production','All scales']]
};
const hubs={
 Academy:['Level','Study time','Prerequisites','My courses','Course or resource','Enroll in a course to continue from your last lesson here.'],
 Careers:['Employment','Workplace','Salary range and benefits','Applications','Job opening','Applications submitted through SAGE and employer decisions appear here.'],
 Industry:['Capability','Production scale','Order minimum and lead time','Enquiries','Supplier listing','Your requests for quotes and supplier responses appear here.']
};
function hubOptions(kind,search){
 const [type,mode]=hubs[kind],current=search?filters:{};
 return ['track_type','track_mode'].map((key,i)=>{
  const label=i?mode:type;
  const select=choice(key,label,[['',search?label+' · Any':'Optional'],...trackOptions[kind][i]],current[key]);
  return search?select:'<label>'+label+select+'</label>';
 }).join('');
}
function hubFields(){
 if(!hubs[section])return '';
 return '<div class="hub-pair">'+hubOptions(section,false)+'</div>'+
 (section==='Academy'?'':field('track_place',section==='Careers'?'Location and hiring regions':'Facility location and service regions',100))+
 field('track_note',hubs[section][2],240);
}
function hubTools(){
 const industry=section==='Industry',learning=section==='Academy';
 const tabs=[['','Explore'],['activity',hubs[section][3]],['saved',industry?'Shortlist':'Saved'],['mine',learning?'Teaching':'My listings']];
 return '<div class="hub-tabs">'+tabs.map(([key,label])=>btn('hubTab',label,key,(filters.shelf||'')===key?'selected':'')).join('')+'</div>'+
 '<form class="hub-query lookup" role="search" data-action="hubSearch"><input name="search" type="search" aria-label="Search '+section+'" maxlength="64" placeholder="'+(learning?'Search courses':industry?'Supplier or region':'Role or skill')+'" value="'+esc(filters.search)+'">'+searchControls(hubOptions(section,true)+
 (learning?'<label><input type="checkbox" name="courses" '+(filters.courses?'checked':'')+'> Courses only</label>':''),filters.courses||filters.track_type||filters.track_mode,
 btn('hubTab','Reset',filters.shelf||''))+'</form>';
}
function hubDetails(r){
 if(!hubs[r.kind])return '';
 const facts=[r.track_type,r.track_mode,r.track_place].filter(Boolean);
 const response=r.owner!==me.uid&&r.proposals?.[0];
 const status=response&&(r.kind==='Careers'||r.kind==='Industry')?stageLabel({...response,entries:r}):'';
 return (facts.length?'<div class="hub-spec">'+facts.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div>':'')+
 (r.track_note?'<p class="hub-note"><b>'+hubs[r.kind][2]+'</b> · '+esc(r.track_note)+'</p>':'')+
 (status?'<div class="hub-status">'+(r.kind==='Careers'?'Application':'Enquiry')+' · '+esc(status)+'</div>':'');
}
function supplierSheet(rows){
 if(section!=='Industry'||filters.shelf!=='saved'||!rows.length)return '';
 const cell=(name,value)=>'<div><dt>'+name+'</dt><dd>'+esc(value||'Ask supplier')+'</dd></div>';
 return '<section class="supplier-sheet"><h2>Compare suppliers</h2><p>Member-provided terms. Confirm capacity and pricing directly.</p><div class="supplier-scroll" tabindex="0" aria-label="Shortlisted suppliers on this page">'+rows.map(r=>
 '<div><small>'+esc(r.companies?.name||r.profiles.name)+'</small><h3>'+esc(r.title)+'</h3><dl>'+
 cell('Capability',r.track_type)+cell('Production scale',r.track_mode)+cell('Region',r.track_place)+cell('Minimum and lead time',r.track_note)+'</dl>'+
 (r.closed?'Closed':r.owner===me.uid?'Your listing':listingActions(r,false))+'</div>').join('')+'</div></section>';
}

function searchBar(){
 if(hubs[section])return hubTools();
 if(section==='Inbox')return stageTools();
 if(section==='Profile')return '';
 const network=['Network','Companies'].includes(section);
 if(section==='Marketplace')return marketSearch();
 return `<form data-action="search" class="filters ${filters.search||filters.companyId||filters.entryId?'expanded':''}" role="search">
 <input name="search" type="search" placeholder="Search ${section==='Home'?'posts and projects':section}" aria-label="Search ${section}" maxlength="64" value="${esc(filters.search)}">
 ${section==='Network'?specialtySelect(filters.discipline,true):''}
 ${network||section==='Home'||section==='Saved'||filters.companyId?'':`<label><input type="checkbox" name="mine" ${filters.mine?'checked':''}>My listings</label>`}
 <button class="primary">Search</button>${filters.search||filters.discipline||filters.specialty||filters.category||filters.mine||filters.companyId||filters.entryId?btn('tab','Clear',section):''}</form>`;
}
const stamp=date=>new Date(date).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
function amount(p){
 return p.amount?'<div class="terms"><strong>'+esc(p.currency)+' '+Number(p.amount).toLocaleString('en-US',{maximumFractionDigits:2})+'</strong><span>'+Number(p.days)+' days</span><span>'+p.plan.length+' milestones</span></div>':'';
}
function stageLabel(p){
 if(p.chosen&&p.pending_review)return 'Awaiting review';
 if(p.entries.kind==='Industry')return ({New:'Sent',Shortlisted:'Under review','In progress':'Discussing terms',Completed:'Resolved'})[p.stage]||p.stage;
 if(p.entries.kind==='Careers')return ({New:'Applied','In progress':'Interviewing',Completed:'Hired'})[p.stage]||p.stage;
 return p.stage;
}
function conversation(r){
 const sent=r.sender===me.uid,latest=r.replies?.[0];
 const name=sent?r.entries.profiles.name:r.profiles.name;
 const lastAuthor=latest?.created_at===r.activity_at?latest?.author:r.created_at===r.activity_at?r.sender:r.entries.owner;
 const unread=lastAuthor!==me.uid&&(!r.receipts?.length||Date.parse(r.receipts[0].seen)<Date.parse(r.activity_at));
 return `<article class="conversation ${unread?'unread':''}"><small>${drafts.has(r.id)?'Draft · ':''}${unread?"● Unread · ":""}${esc(stamp(r.activity_at))} · ${esc(stageLabel(r))}</small><h3>${esc(r.entries.title)}</h3><details class="thread-meta"><summary>Project details</summary>${amount(r)}${projectState(r)}</details>
 ${btn('person',name,sent?r.entries.owner:r.sender)}
 <p class="excerpt">${(latest?.author||r.sender)===me.uid?'You · ':''}${esc(latest?.body||r.message)}</p>
 <footer>${btn('thread','Open conversation →',r.id)}${sent&&!r.chosen?btn('withdraw','Withdraw',r.id):''}</footer></article>`;
}
async function thread(id,offset=0){
 const {proposal:p,rows,more}=await api('thread',{id,offset});
 page=offset;
 const bubble=(author,text,date)=>`<div class="bubble ${author===me.uid?'mine':''}"><strong>${esc(author===me.uid?'You':author===p.sender?p.profiles.name:p.entries.profiles.name)}</strong>
 <p>${esc(text)}</p><time>${esc(stamp(date))}</time></div>`;
 openEditor(`<small>Private conversation</small><h3>${esc(p.entries.title)}</h3>${review(p)}
 <div class="row">${more?btn('older','← Older',id):''}${offset?btn('newer','Newer →',id):'<button type="button" id="new-activity" data-action="refreshThread" data-id="'+esc(id)+'">Refresh</button>'}</div>
 <div class="messages">${more?'':bubble(p.sender,p.message,p.created_at)}${rows.map(r=>bubble(r.author,r.body,r.created_at)).join('')}</div>
 ${form('message',field('message','Reply',1200,1,drafts.get(id)||'','area')+'<div class="row"><span class="hint">Draft kept in this tab until reload</span><output id="remaining">'+(1200-(drafts.get(id)||'').length)+' left</output></div>','Send reply',id)}`);
 const list=$('.messages');
 list.scrollTop=list.scrollHeight;
 if(window.matchMedia?.('(max-width:700px)').matches&&rows.length>2&&!offset&&!p.pending_review)
  modal.scrollTop=modal.scrollHeight;
}


function companyForm(c={}){
 return `<small>Company directory</small><h2>${c.id?'Edit company':'Add your company'}</h2>
 <p>One page per member. Only add a company you represent. Other members can see who manages it.</p>`+
 form('company',field('name','Company name',100,2,c.name)+field('specialty','Specialties',140,2,c.specialty)+field('website','Company website (https://)',500,8,c.website,'url')+field('description','Services and capabilities',1200,10,c.description,'area'),'Save company');
}
const external=(url,label)=>url?.startsWith('https://')?`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${label} ↗</a>`:'';
const avatar=name=>`<span class="avatar" aria-hidden="true">${esc(name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase())}</span>`;
const chips=txt=>`<div class="chips">${txt.split(',').map(v=>v.trim()).filter(Boolean).map(v=>`<span>${esc(v)}</span>`).join('')}</div>`;
function companyReview(r){
 const badge=r.reviewed_at?'<small>Company page reviewed · '+esc(stamp(r.reviewed_at))+'</small>':'<small>Self-reported company page</small>';
 return badge+(me.admin&&me.uid!==r.id?btn(r.reviewed_at?'unreview':'verifyPage',r.reviewed_at?'Remove review':'Mark page reviewed',r.id+'|'+r.revision):'');
}
function memberTopics(p){
 const seen=new Set(),topics=[];
 for(const raw of String(p?.skills||'').split(/[,;]/)){
  const term=raw.trim().replace(/\s+/g,' '),key=term.toLowerCase();
  if(term.length<2||term.length>48||seen.has(key))continue;
  seen.add(key);topics.push(term);
 }
 return topics;
}
function commonTopics(p){
 if(!p||p.id===me.uid)return [];
 const theirs=new Set(memberTopics(p).map(t=>t.toLowerCase()));
 return memberTopics(me.profile).filter(t=>theirs.has(t.toLowerCase()));
}
function connectionReason(p){
 if(!p||p.id===me.uid)return '';
 const shared=commonTopics(p).slice(0,3);
 const reason=shared.length?'In common · '+shared.join(' · '):
   p.discipline&&p.discipline===me.profile?.discipline?'Same specialization · '+p.discipline:'';
 return reason?'<small class="peer-reason">'+esc(reason)+'</small>':'';
}
function networkTopics(){
 const topics=memberTopics(me.profile).filter(t=>/^[\p{L}\p{N} -]+$/u.test(t)).slice(0,5);
 if(!topics.length)return '';
 return '<div class="network-topics" role="group" aria-label="Find members by your interests"><span>Your topics</span>'+
 topics.map(t=>'<button type="button" data-action="peerTopic" aria-pressed="'+(filters.search===t)+'" data-id="'+esc(t)+'">'+esc(t)+'</button>').join('')+'</div>';
}
let visiblePeers=[];
function introTopic(id){
 return commonTopics(visiblePeers.find(p=>p.id===id))[0];
}
function directory(r){
 const company=section==='Companies';
 if(company)return `<article class="directory-card"><div class="directory-name">${face(r)}<h3>${esc(r.name)}</h3></div>
 <p>${esc(r.description)}</p>${chips(r.specialty)}${companyReview(r)+external(r.website,'Company website')}
 <footer>${btn('companyPosts','Company listings',r.id)}${btn('person','View manager',r.id)}</footer></article>`;
 const theme=covers.includes(r.cover)?r.cover:covers[Array.from(String(r.id)).reduce((n,c)=>n+c.charCodeAt(0),0)%covers.length];
 const actions=follow(r)+dmButton(r.id);
 return `<article class="directory-card peer cover-${theme}">
 <div class="peer-banner"></div>${face(r)}
 <h3>${btn('person',r.name,r.id)}</h3>
 <p>${esc(r.headline||r.discipline||'')}</p>
 ${r.location?'<small>'+esc(r.location)+'</small>':''}
 ${connectionReason(r)||chips((r.skills||'').split(',').slice(0,2).join(','))}
 ${actions?'<footer>'+actions+'</footer>':'<small>Your profile</small>'}</article>`;
}
function courseButton(r){
 if(!r.lesson_count||(r.closed&&r.owner!==me.uid&&!r.course_progress?.length))return '';
 const n=r.course_progress?.[0]?.done;
 return '<div class="course-card"><small>'+r.lesson_count+' lessons'+(n!=null?' · '+n+' finished':'')+'</small>'+
 (n!=null?'<progress aria-label="Lessons completed" max="'+r.lesson_count+'" value="'+n+'"></progress>':'')+
 btn('course',r.owner===me.uid?'Instructor overview':n==null?'Enroll and start':n===r.lesson_count?'Review course':'Continue course',r.id,'primary')+'</div>';
}
async function course(id,step){
 const result=await api('lesson',{id,step});
 const {lessons,done}=result,author=done==null;
 const header=author?'Instructor overview':done===lessons.length?'Course completed':done+' of '+lessons.length+' completed';
 const title=feedRows.find(r=>r.id===id)?.title;
 openEditor('<section class="course-reader"><small class="section-index">Academy / '+header+'</small>'+(title?'<h2>'+esc(title)+'</h2>':'')+
 (done===lessons.length?'<p class="course-end">All '+done+' lessons complete. Open any lesson below to revisit the exercise.</p>':'')+
 (author?'<h2>'+result.enrolled+' enrolled · '+result.finished+' finished</h2>':'<progress aria-label="Lessons completed" max="'+lessons.length+'" value="'+done+'"></progress>')+
 lessons.map((lesson,i)=>{
  const [title,...body]=lesson.split('\n');
  return '<details class="lesson" data-state="'+(author?'preview':i<done?'finished':i===done?'current':'upcoming')+'" '+(i===(author?0:done)?'open':'')+'><summary>'+(i+1)+'. '+esc(title)+(i<done?' ✓':i===done?' <span class="current-step">Current</span>':'')+'</summary><p>'+esc(body.join('\n'))+'</p>'+
  (i===done?form('lesson','<input type="hidden" name="step" value="'+i+'">',i+1===lessons.length?'Finish course':'Complete and continue',id):'')+'</details>';
 }).join('')+'</section>');
 if(!author)await render();
}
function progress(r){
 if(r.lesson_count&&r.course_progress?.length)return '';
 const current=r.tracking?.[0]?.status;
 const steps=r.lesson_count||r.proposals?.length&&r.owner!==me.uid&&['Industry','Careers'].includes(r.kind)?[]:{Academy:['Learning','Completed'],Careers:['Applied','Interviewing'],Industry:['Contacted','Evaluating']}[r.kind]||[];
 if(!current)return r.kind==='Post'?postAction('save','Save',r.id,'Saved'):btn('save','Save +',r.id);
 return `<form data-action="track" data-id="${r.id}" class="progress"><select name="status" aria-label="My progress">${Array.from(new Set(['Saved',...steps,current,'Remove'])).map(v=>`<option value="${v==='Remove'?'':v}" ${current===v?'selected':''}>${v}</option>`).join('')}</select><button>Update</button></form>`;
}
function deliveryFiles(p){
 if(!p.files?.length)return '';
 return '<section class="deliveries"><h3>Private deliveries</h3>'+p.files.map(f=>
  '<div><span>Milestone '+(f.step+1)+' · Version '+f.revision+' · '+esc(f.decision)+'</span>'+
  btn('downloadDelivery','Download '+f.name,p.id+'|'+f.id+'|'+f.sha256)+
  '<small>'+f.bytes+' bytes</small></div>').join('')+'</section>';
}
async function readDelivery(file){
 if(!file?.name)return;
 if(!file.size||file.size>98304)throw Error('Choose a file between 1 byte and 96 KiB.');
 const bytes=new Uint8Array(await file.arrayBuffer());
 let binary='';
 for(const byte of bytes)binary+=String.fromCharCode(byte);
 return {name:file.name,data:btoa(binary)};
}
async function downloadDelivery(key){
 const [id,file,expected]=key.split('|');
 const result=await api('downloadDelivery',{id,file});
 const bytes=Uint8Array.from(atob(result.data),c=>c.charCodeAt(0));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const actual=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 if(actual!==expected||actual!==result.sha256)throw Error('File integrity check failed. Refresh the conversation.');
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
 link.download=result.name;document.body.append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function bidReview(p){
 const buyer=p.entries.owner===me.uid,index=p.checkpoint||0;
 const summary=amount(p)+projectState(p)+'<ol class="steps">'+p.plan.map((step,i)=>'<li class="'+(i<index?'done':i===index&&p.chosen?'current':'')+'">'+esc(step)+(i<index?' · Approved':'')+'</li>').join('')+'</ol>';
 if(!p.chosen)return summary+(buyer&&!p.entries.assigned?stageForm(p,['New','Shortlisted','Declined'])+
  (!p.entries.closed&&p.stage!=='Declined'?btn('award','Select proposal',p.id,'primary'):''):'<small>'+esc(p.stage)+'</small>');
 const files=deliveryFiles(p);
 if(index===p.plan.length)return summary+files;
 const waiting=p.pending_review;
 const prompt=waiting?'Review the latest submission':'Submit a nonconfidential delivery summary';
 const actionable=buyer===waiting;
 return summary+files+'<small>Milestone '+(index+1)+' / '+p.plan.length+'</small><h3>'+esc(p.plan[index])+'</h3>'+
 (actionable?form('milestone','<input type="hidden" name="expected" value="'+index+'">'+
 (buyer?'<label>Decision<select name="operation"><option value="revise">Request changes</option><option value="approve">Approve milestone</option></select></label>':'<input type="hidden" name="operation" value="submit">')+
  field('note',prompt,800,3,'','area')+
  (!buyer&&me.handover?'<label>Private file (optional)<input type="file" name="delivery" accept=".sv,.svh,.v,.vh,.vhd,.vhdl,.txt,.mem,.hex,.vcd,.sdc"></label><p class="hint">UTF-8 text up to 96 KiB. Use letters, numbers, hyphens or underscores in the filename. Only the client and selected designer can download revisions. Use non-confidential samples only.</p>':''),buyer?'Record decision':'Submit for review',p.id):
 tour&&buyer?btn('simulateDelivery','Simulate engineer delivery',p.id,'primary'):'<p>'+(waiting?'Waiting for the buyer to review your work.':'Waiting for the engineer to submit this milestone.')+'</p>');
}
function review(p){
 if(p.amount&&p.entries.kind==='Request')return bidReview(p);
 return external(p.portfolio_url,'Candidate CV or portfolio')+stageForm(p,['New','Shortlisted','In progress','Completed','Declined']);
}
function stageForm(p,stages){
 if(p.entries.owner!==me.uid)return `<small>Stage · ${esc(stageLabel(p))}</small>`;
 return `<form data-action="stage" class="progress" data-id="${p.id}"><select name="stage" aria-label="Proposal stage">${stages.map(v=>`<option value="${v}" ${v===p.stage?'selected':''}>${esc(stageLabel({...p,stage:v}))}</option>`).join('')}</select><button>Update stage</button></form>`;
}
let wireCache=null,wireTime=0,wireRequest;
const newsDiscussions=new WeakMap();
async function populateNews(slot){
 if(!slot||tour||typeof fetch!=='function')return;
 try{
  if(!wireCache||Date.now()-wireTime>900000){
   if(!wireRequest)wireRequest=fetch('/api/wire',{credentials:'omit',signal:AbortSignal.timeout(7500)}).then(async r=>{
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!data.items?.length)throw Error();
    wireCache=data.items;wireTime=Date.now();
   }).finally(()=>{wireRequest=null;});
   await wireRequest;
  }
 }catch{}
 if(!slot.isConnected)return;
 if(!wireCache){
  slot.innerHTML='<p>Industry headlines are temporarily unavailable. '+external('https://www.eetimes.com/','EE Times')+' '+external('https://spectrum.ieee.org/topic/semiconductors/','IEEE Spectrum')+'</p>'+btn('retryNews','Retry');
  return;
 }
 paintNews(slot);
 const member=me,articles=wireCache;
 try{
  const {items}=await requestData('storyThreads',{links:articles.map(x=>x.url)});
  if(!slot.isConnected||member!==me||articles!==wireCache||!items?.length)return;
  newsDiscussions.set(slot,new Map(items.map(x=>[x.link,x.id])));
  for(const button of slot.querySelectorAll('[data-action=discussStory]')){
   const id=newsDiscussions.get(slot).get(articles[Number(button.dataset.id)]?.url);
   if(id&&button!==document.activeElement)button.outerHTML=btn('showPost','Join discussion',id);
  }
 }catch{} // News and posting remain available if the lookup fails.
}
const newsInterests={
 Design:['Verification','Digital design','Physical design','FPGA','EDA & software','Architecture','Analog & mixed signal','RTL','UVM','Verilog','VHDL','RISC-V','ASIC'],
 Fabrication:['Device engineering','Process & fabrication','Packaging & chiplets','Test & reliability','Lithography','Packaging','Yield'],
 Compute:['Architecture','Embedded systems','AI','GPU','CPU','RISC-V'],
 Memory:['Memory','DRAM','HBM','NAND','SRAM'],
 Industry:['Product & business','Research & education']
};
function rankedNews(articles,profile,latest=false){
 const terms=[...(profile.privateTerms||[]),profile.discipline,...(profile.skills||'').split(/[,;]/)].map(t=>t?.trim()).filter(t=>t?.length>=2);
 return articles.map((item,index)=>{
   const title=' '+item.title.toLowerCase().replace(/[^a-z0-9+#-]+/g,' ')+' ';
   const exact=terms.find(t=>title.includes(' '+t.toLowerCase()+' '));
   const related=terms.find(t=>newsInterests[item.topic]?.some(v=>v.toLowerCase()===t.toLowerCase()));
   const bonus=latest?0:exact?96:related?48:0;
   return {item,index,reason:bonus?(exact||related):'',score:Date.parse(item.date)+bonus*3600000};
 }).sort((a,b)=>b.score-a.score||a.index-b.index);
}
function paintNews(slot){
 const topic=filters.news?filters.topic:'';
 const ranked=rankedNews(wireCache,me.profile,filters.news||filters.latest);
 const items=ranked.filter(r=>!topic||r.item.topic===topic);
 const limit=filters.news?28:slot.dataset.posts==='0'?4:2;
 const choices=filters.news?'<div class="news-topics">'+['',...new Set(wireCache.map(x=>x.topic))].map(t=>btn('newsTopic',t||'All',t,(topic||'')===t?'selected':'')).join('')+'</div>':'';
 slot.innerHTML='<div class="wire-label">Industry news</div>'+choices+items.slice(0,limit).map(({item,index,reason},i)=>story(item,index,i===0&&slot.dataset.posts==='0',reason,newsDiscussions.get(slot)?.get(item.url))).join('')+
 (!items.length?'<p>No recent headlines in this topic.</p>':'')+(limit<items.length?btn('feed','More industry headlines →','discussions','more-wire'):'');
 if(!tour)window.SageSocial?.mount(slot);
}
function story(item,index,lead,reason,postId){
 const {source,title,topic,date,url}=item;
 if(!url.startsWith('https://'))return '';
 const day=new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
 const art={Design:'die',Compute:'chip',Memory:'wafer',Fabrication:'fabrication',Industry:'engineering'}[topic]||'chip';
 return '<article class="story '+(lead?'lead':'')+'"><a href="'+esc(url)+'" rel="noopener noreferrer" target="_blank">'+
 (lead?'<img alt="" width="640" height="208" src="/assets/'+art+'.webp">':'')+
 '<span class="source">'+esc(source)+' <time>'+esc(day)+'</time></span><h3>'+esc(title)+' ↗</h3></a>'+
 '<footer><small>'+esc(topic)+(reason?' · '+esc(reason):'')+'</small>'+(postId?btn('showPost','Join discussion',postId):btn('discussStory','Start a discussion',String(index)))+'</footer></article>';
}
// Editorial prompts only. Never count them as posts or attribute them to members.
const prompts=[
 [/physical design|timing|sta\b/i,'Physical design','A path misses timing just after routing. What do you check first?','Describe the report or measurement that would guide your next step.'],
 [/verif|uvm|cocotb/i,'Verification','A regression fails once in 500 runs. What would you log on the next run?','Which details would help someone else reproduce the failure?'],
 [/fpga|rtl|verilog|vhdl/i,'FPGA','Your simulation passes, but the board stays silent. Where do you start?','Name the first signal you would probe and explain why.'],
 [/risc.?v|cpu|architecture/i,'Architecture','Your core runs out of area. What would you simplify first?','Describe the workload and the performance trade-off.'],
 [/analog|mixed.signal/i,'Analog','Your amplifier oscillates on the bench. What is your first measurement?','Explain how you would separate a circuit problem from a measurement issue.'],
 [/packag|chiplet/i,'Packaging','When would you split a design into chiplets?','Pick a product and explain which constraint drives your decision.'],
 [/software|developer|python|eda/i,'Design tools','Which repetitive step in your design flow would you automate first?','Describe the input, the output and how you would check the result.'],
 [/student|learn/i,'Learning','What small project helped you understand how a chip works?','Share a starting point and one mistake worth avoiding.']
];
let promptHidden=false;
function promptIndex(){
 const match=prompts.findIndex(([pattern])=>pattern.test(me?.profile?.skills||''));
 return match<0?Math.floor(Date.now()/86400000)%prompts.length:match;
}
function promptBody(i){
 const [,topic,question]=prompts[i];
 return '<div aria-live="polite"><small>SAGE prompt · '+esc(topic)+'</small><h3>'+esc(question)+'</h3></div>'+
 '<div class="prompt-actions">'+btn('answerPrompt','Write a post',String(i),'primary')+btn('nextPrompt','Another question',String(i))+'</div>';
}
function promptPanel(){
 if(tour||promptHidden||!forYou())return '';
 return '<section class="sage-prompt" aria-label="Community question">'+btn('hidePrompt','Dismiss')+'<div class="prompt-body">'+promptBody(promptIndex())+'</div></section>';
}
function community(rows,spotlight){
 if(filters.explore)return (spotlight?.fallback?'<p>Suggestions are temporarily unavailable. Browse the network or try again later.</p>':'')+discovery(spotlight);
 if(filters.mine||filters.search||filters.following||filters.entryId||filters.companyId||offset){
   const back=filters.entryId?btn('feed','← Explore','explore'):filters.mine?'<h2>My posts</h2>':'';
   return back+(rows.map(card).join('')||empty());
 }
 const pulse=!tour?'<section data-pulse aria-label="SAGE Pulse"></section>':'';
 if(filters.news&&pulse&&!filters.discussions)return pulse;
 const posts=filters.news?[]:rows.slice();
 // Put a member conversation first among desktop community posts, preserving all other ranks.
 if(forYou()&&typeof window!=='undefined'&&window.matchMedia?.('(min-width:701px)').matches){
   const lead=posts.findIndex(r=>r.kind==='Post'&&!r.closed);
   if(lead>0)posts.unshift(posts.splice(lead,1)[0]);
 }
 const wire=(tour||me?.cohort||forYou())?'':'<section class="wire" aria-label="Industry news" data-posts="'+posts.length+'"><p role="status">Loading industry headlines…</p></section>';
 const recommendations=forYou()?'<div class="in-stream-suggestions">'+discovery(spotlight,true)+'</div>':'';
 const note=spotlight?.fallback?'<p>Showing the latest posts while suggestions are unavailable.</p>':'';
 const prompt=posts.length<3?promptPanel():'';
 const leadCount=pulse&&forYou()?3:2;
 return note+(!posts.length&&!filters.news&&!tour&&forYou()?logicSample():'')+posts.slice(0,leadCount).map(card).join('')+prompt+wire+recommendations+posts.slice(leadCount).map(card).join('');
}
function dmButton(id){
 return id&&id!==me.uid?btn('dm','Message',id,'dm-button'):'';
}
function msgTime(date){
 const d=new Date(date),now=new Date()
 return d.toDateString()===now.toDateString()?d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):d.toLocaleDateString([], {day:'numeric',month:'short'})
}
function dmRow(r){
 return '<article class="conversation dm-row '+(r.fresh?'unread':'')+'"><button type="button" data-action="dm" data-id="'+esc(r.id)+'">'+face(r)+'<span class="msg-copy"><b>'+esc(r.name)+'</b><span class="dm-text">'+(r.sent?'You: ':'')+esc(r.body)+'</span></span><span class="msg-meta"><time>'+esc(msgTime(r.created_at))+'</time>'+(r.fresh?'<i aria-label="Unread"></i>':'')+'</span></button></article>';
}
function filterChats(){
 const q=document.querySelector('#find-chat')
 if(!q)return
 let n=0
 for(const el of view.querySelectorAll('.dm-row')){
 el.hidden=(!el.textContent.toLowerCase().includes(q.value.trim().toLowerCase())||(document.querySelector('#only-new').getAttribute('aria-pressed')==='true'&&!el.classList.contains('unread')))
 if(!el.hidden)n++
 }
 document.querySelector('#no-match').hidden=!!n||!view.querySelector('.dm-row')
}
document.addEventListener('input',e=>{
 if(e.target.id==='find-chat')filterChats()
 if(e.target.matches('form[data-action=dmSend] textarea')){
 e.target.style.height='auto';e.target.style.height=Math.min(120,e.target.scrollHeight)+'px'
 }
})
document.addEventListener('click',e=>{
 const b=e.target.closest('#only-new')
 if(b){b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));filterChats()}
})
document.addEventListener('keydown',e=>{
 if(e.target.matches('form[data-action=dmSend] textarea')&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){
 e.preventDefault();if(e.target.value.trim()&&!busy)e.target.form.requestSubmit()
 }
})
let directPage=0,watcher=null,connected=false;
const chatLog=()=>modal.open?$('.direct-log'):null;
function connectionLabel(){
 const label=$('#dm-connection');
 if(label)label.textContent=tour?'Practice':connected?'Live':'Periodic refresh';
}
function stopInbox(){
 watcher?.stop();watcher=null;connected=false;
 $('#dm-notice')?.remove?.();
}
function startInbox(){
 stopInbox();
 if(tour||!window.watchInbox||!me?.profile)return;
 const user=me;
 let newest,lastIncoming,notified;
 watcher=window.watchInbox({
   peer:()=>chatLog()?.dataset.peer||null,
   live:value=>{connected=value;connectionLabel();},
   read:params=>requestData('inboxStatus',params),
   failed:()=>{if(user===me&&chatLog())$('#dm-connection').textContent='Retrying…';},
   async apply(info,peer){
     if(user!==me||document.hidden)return;
     if(busy||checking){
      if(newest===undefined){newest=info.latest;lastIncoming=info.incoming;}
      return true;
     }
     const log=chatLog();
     if(info.latest&&!center.direct)center.direct=1;
     const changed=info.latest!==newest;
     const incoming=info.incoming&&(!lastIncoming||BigInt(info.incoming)>BigInt(lastIncoming));
     const update=info.dmUnread!==(center.dmUnread||0);
     if(update){
       center.unread=Math.max(0,(center.unread||0)-(center.dmUnread||0))+info.dmUnread;
       center.dmUnread=info.dmUnread;showTools();
       const tab=$('.channels [data-action=dmList]');
       if(tab)tab.textContent='Direct'+(info.dmUnread?' · '+info.dmUnread:'');
     }
     if(!info.dmUnread)$('#dm-notice')?.remove();
     if(log&&!directPage&&info.thread&&info.thread!==log.dataset.last){
       if(log.scrollHeight-log.scrollTop-log.clientHeight>56||!document.hasFocus()){
         $('#dm-jump').hidden=false;
       }else{
         const result=await requestData('direct',{id:peer,mode:'open',offset:0});
         if(me!==user||log!==chatLog()||document.hidden||busy)return true;
         // Preserve the editor, keyboard, selection and any unsent draft.
         if($('form[data-action=dmSend]')&&!result.disabled&&!result.waiting){
           log.innerHTML=bubbles(result);log.dataset.last=String(result.rows.at(-1)?.id||'');
           log.scrollTop=log.scrollHeight;$('#dm-jump').hidden=true;
           const older=$('#dm-older');if(older)older.hidden=!result.more;
         }else drawChat(peer,result,0);
         newest=info.latest;lastIncoming=info.incoming||lastIncoming;
         return true;
       }
     }
     if(incoming&&newest!==undefined&&!modal.open&&notified!==info.incoming&&!(section==='Inbox'&&filters.direct)){
       notified=info.incoming;
       $('#dm-notice')?.remove();
       document.body.insertAdjacentHTML('beforeend','<div id="dm-notice" role="status">'+btn('dmList','New direct message · Open inbox →')+btn('hideNotice','Dismiss')+'</div>');
       const toast=$('#dm-notice');setTimeout(()=>toast?.remove(),8500);
     }
     if(!modal.open&&section==='Inbox'&&filters.direct&&!offset&&(changed||update)){
       const page=await requestData('browse',{view:'Inbox',direct:true,offset:0});
       if(user!==me||busy||modal.open||section!=='Inbox'||!filters.direct||offset)return true;
       const grid=$('#view .grid');
       if(grid)grid.innerHTML=page.rows.map(dmRow).join('')||empty();filterChats();
       const pages=$('#view .inbox-pages');
       if(pages)pages.innerHTML=page.more?btn('next','Next →'):'';
       center=page.counts;showTools();
     }
     newest=info.latest;lastIncoming=info.incoming||lastIncoming;
     connectionLabel();
   }
 });
}
function bubbles({rows,name}){
 let day=''
 return rows.map(row=>{const d=new Date(row.created_at),next=d.toDateString(),divider=day===next?'':'<div class="chat-day">'+(next===new Date().toDateString()?'Today':esc(d.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})))+'</div>';day=next;return divider+'<div class="bubble '+(row.sent?'mine':'')+'"><p>'+esc(row.body)+'</p><time>'+esc(new Date(row.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}))+(row.sent?' · Sent':'')+'</time></div>'}).join('');
}
async function direct(id,mode='open',message='',skip=0){
 const previous=chatLog(),key='dm-'+id;
 const result=await api('direct',{id,mode,message,offset:skip});
 // Only clear the text actually submitted. Typing can continue during a slow send.
 if(mode==='send'&&drafts.get(key)===message)drafts.delete(key);
 // Profile and feed counts can predate the first conversation.
 if(result.rows.length&&!center.direct)center.direct=1;
 const dismissed=previous&&previous!==chatLog();
 if(!dismissed){
   const input=previous&&$('form[data-action=dmSend] textarea');
   if(mode==='send'&&input&&!result.waiting&&!result.disabled&&!result.intro&&!result.request){
     if(input.value===message){input.value='';input.style.height='auto'}
     previous.innerHTML=bubbles(result);
     previous.dataset.last=String(result.rows.at(-1)?.id||'');
     previous.scrollTop=previous.scrollHeight;
     $('#dm-jump').hidden=true;
     $('#dm-older').hidden=!result.more;
   }else drawChat(id,result,skip);
 }
 $('#dm-notice')?.remove();
 watcher?.refresh();
 // Opening a conversation doesn't change a feed or a profile.
 if(section==='Inbox'||mode==='block'||mode==='unblock'){
 const query=document.querySelector('#find-chat')?.value
 const unread=document.querySelector('#only-new')?.getAttribute('aria-pressed')
 await render()
 const rail=modal.querySelector('.chat-rail')
 if(rail){
 rail.innerHTML='<h2>Messages</h2>'+Array.from(view.querySelectorAll('.dm-row'),r=>r.outerHTML).join('')
 for(const b of rail.querySelectorAll('button'))if(b.dataset.id===id)b.setAttribute('aria-current','true')
 }
 if(document.querySelector('#find-chat')){
 document.querySelector('#find-chat').value=query||''
 document.querySelector('#only-new').setAttribute('aria-pressed',unread||'false')
 filterChats()
 }
}
}
function drawChat(id,result,skip){
 directPage=skip;
 const draft=drafts.get('dm-'+id)||'';
 const {name,rows,disabled,blocked,waiting,request,intro,more}=result;
 const rail=section==='Inbox'&&filters.direct?Array.from(view.querySelectorAll('.dm-row:not([hidden])'),r=>r.outerHTML).join(''):''
 openEditor((rail?'<aside class="chat-rail"><h2>Messages</h2>'+rail+'</aside>':'')+'<div class="dm-head"><button type="button" class="chat-person" data-action="person" data-id="'+esc(id)+'" aria-label="Open profile for '+esc(name)+'">'+avatar(name)+'<span><b>'+esc(name)+'</b><span id="dm-connection"></span></span></button>'+
 '<details class="dm-menu"><summary aria-label="Conversation options">•••</summary><div>'+btn(blocked?'dmUnblock':'dmBlock',blocked?'Unblock':'Block',id)+(tour?'':btn('dmReport','Report abuse',id))+'</div></details></div>'+
 '<div class="row dm-nav">'+btn('dm','Latest',id)+'<span id="dm-older" '+(more?'':'hidden')+'>'+btn('dmOlder','Older',id)+'</span>'+(skip?btn('dmNewer','Newer',id):'')+'</div>'+
 '<div class="messages direct-log" role="log" aria-label="Conversation" data-peer="'+esc(id)+'" data-last="'+esc(rows.at(-1)?.id||'')+'">'+bubbles(result)+'</div>'+
 '<div id="dm-jump" hidden>'+btn('dm','New messages ↓',id)+'</div>'+
 (disabled?'<p>Direct messaging is unavailable.</p>':waiting?'<p>Introduction sent. You can continue when they reply.</p>':skip?'':(
 (intro?'<p>Send one introduction. Wait for a reply before sending more.</p>'+(introTopic(id)&&!draft?btn('suggestIntro','Draft a question about '+introTopic(id),id,'intro-topic'):''):request?'<p>Reply to allow further messages. You can block this member at any time.</p>':'')+
 form('dmSend','<textarea rows="1" name="message" aria-label="'+(intro?'Introduction':'Message')+'" placeholder="'+(intro?'Introduce yourself…':'Write a message…')+'" maxlength="1200" required>'+esc(draft)+'</textarea>',intro?'Send introduction':'Send',id))));
 const active=Array.from(modal.querySelectorAll('.chat-rail button')).find(b=>b.dataset.id===id)
 if(active)active.setAttribute('aria-current','true')
 const send=modal.querySelector('form[data-action=dmSend] button.primary')
 if(send)send.setAttribute('aria-label',send.textContent)
 connectionLabel();
 const list=$('.direct-log');list.scrollTop=list.scrollHeight;
}
const replyDrafts=new Map();
function quickComment(r){
 if(section!=='Home'||r.closed||!['Post','Portfolio'].includes(r.kind))return '';
 return '<form class="pc-only feed-reply" data-action="feedReply" data-id="'+esc(r.id)+'">'+face(me.profile)+
 '<input name="message" autocomplete="off" aria-label="Comment on '+esc(r.title)+'" placeholder="Add a comment…" maxlength="600" required value="'+esc(replyDrafts.get(r.id))+'"><button>Post</button></form>';
}
function feedIdentity(data){
 const p=me.profile;
 const topics=(p.skills||'').split(',').map(s=>s.trim()).filter(Boolean).slice(0,5);
 return '<aside class="identity-column"><button class="feed-profile" data-action="tab" data-id="Profile">'+face(p)+'<strong>'+esc(p.name)+'</strong><span>'+esc(p.headline)+'</span><small>'+esc(p.location||'')+'</small></button>'+
 '<section class="feed-links">'+(Number.isInteger(data?.following)?btn('feed','Following · '+data.following,'following'):'')+btn('mine','My posts')+btn('tab','Saved items','Saved')+'</section>'+
 '<section class="work-links">'+['Marketplace','Academy','Companies','Industry'].map(k=>'<button data-action="tab" data-id="'+k+'">'+icon(k)+k+'</button>').join('')+(!tour?'<button data-action="dnaBrowse">'+icon('Chip')+'Chip DNA</button>':'')+'</section>'+
 (topics.length?'<section class="my-topics"><h2>My topics</h2>'+topics.map(t=>btn('topicSearch','# '+t,t.slice(0,64))).join('')+'</section>':'')+'</aside>';
}
function socialColumn(rows,data){
 const suggestions=filters.explore?[]:(data?.people||[]).slice(0,3);
 const chats=rows.filter(r=>r.discussion?.[0]?.count>0).sort((a,b)=>b.discussion[0].count-a.discussion[0].count).slice(0,3);
 const picks=(data?.picks||[]).slice(0,3);
 return '<aside class="pc-only community-column">'+
 (picks.length?'<section class="brief-list"><h2>On your radar</h2>'+picks.map(x=>'<button data-action="showPost" data-id="'+esc(x.id)+'"><small>'+esc(opportunities[x.kind]||x.kind)+'</small>'+esc(x.title)+'</button>').join('')+'</section>':'')+
 (suggestions.length?'<section><h2>People to follow</h2>'+suggestions.map(p=>'<div class="peer">'+face(p)+'<button class="peer-name" data-action="person" data-id="'+esc(p.id)+'"><strong>'+esc(p.name)+'</strong><span>'+esc(p.headline)+'</span>'+(p.reason?'<small class="peer-reason">'+esc(p.reason)+'</small>':'')+'</button>'+follow(p)+'</div>').join('')+btn('tab','More people →','Network')+'</section>':
 '<section><h2>Find your people</h2><p>Look for engineers by skill or specialty.</p>'+btn('tab','Explore the network →','Network')+'</section>')+
 (chats.length?'<section><h2>In conversation</h2>'+chats.map(r=>'<button class="conversation-link" data-action="comments" data-id="'+esc(r.id)+'">'+esc(r.title)+'<span>'+esc(r.profiles.name)+' · '+Number(r.discussion[0].count)+(Number(r.discussion[0].count)===1?' comment':' comments')+'</span></button>').join('')+'</section>':'')+
 '</aside>';
}

function logicSample(){
 return '<section class="logic-sample"><div class="sample-board"><div><button data-action="logicInput" aria-pressed="true" data-id="A" aria-label="Toggle input A">A  1</button><button data-action="logicInput" aria-pressed="false" data-id="B" aria-label="Toggle input B">B  0</button></div><svg viewBox="0 0 240 108" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M0 26H88M0 82H88M173 54H240M61 9Q101 54 61 99"/><path fill="#aebe9f" d="M73 9Q143 9 173 54Q143 99 73 99Q113 54 73 9Z"/></svg><output aria-live="polite">Y = 1</output></div><div class="sample-caption"><div><h2>Try an XOR gate</h2><p>Tap A or B. The output lights up when they differ.</p></div>'+btn('dnaBrowse','Chip DNA ↗')+'</div></section>';
}
function overview(){
 return '<div class="feedhead"><h1>Feed</h1><button class="compose" aria-label="Share a post" type="button" data-action="create"><span class="original-compose">New post</span><span class="pc-only compose-prompt">'+face(me.profile)+'Start a post</span><b aria-hidden="true">＋</b></button><div class="pc-only compose-options">'+[['photo','Photo'],['code','Code'],['question','Question']].map(([key,text])=>'<button data-action="composeExtra" data-id="'+key+'">'+icon(key==='question'?'Ask':text)+text+'</button>').join('')+'</div></div>';
}
function empty(){
 if(hubs[section]&&(filters.track_type||filters.track_mode||filters.courses||filters.search))return '<article><h3>No matches</h3>'+btn('hubTab','Clear filters',filters.shelf||'')+'</article>';
 if(hubs[section]&&filters.shelf&&filters.shelf!=='mine')return '<article><h3>'+(filters.shelf==='activity'?hubs[section][3]:'Nothing saved yet')+'</h3><p>'+(filters.shelf==='activity'?hubs[section][5]:section==='Industry'?'Save suppliers to compare their capabilities and production terms here.':'Save a listing to find it here.')+'</p>'+btn('hubTab','Explore '+section)+'</article>';
 if(filters.compare)return '<article><h3>'+(filters.shortlist?'No shortlisted proposals':'No proposals yet')+'</h3>'+btn('tab','Back to marketplace','Marketplace')+'</article>';
 if(section==='Inbox'&&filters.direct)return '<article><h3>Direct messages</h3><p>Find an engineer and introduce yourself with a question about a shared tool or design.</p>'+btn('tab','Find people','Network')+'</article>';
 if(filters.following&&!filters.search)return '<article class="build-feed">'+icon('Network')+'<h3>Build your feed</h3><p>Updates from people you follow will appear here.</p>'+btn('tab','Find people →','Network')+'</article>';
 if(filters.entryId)return section==='Inbox'?'<article>No responses match this view.</article>':'<article>Post no longer available.</article>';
 if(filters.projects)return '<article><h3>No projects here yet</h3><p>Selected proposals appear here for delivery and review. Choose All projects to include completed work.</p></article>';
 if(filters.search||filters.mine||filters.firms||filters.unit||filters.market_area||filters.category||filters.companyId||filters.stage||filters.specialty)return '<article><h3>No matching results</h3><p>Clear the filters or try another keyword.</p></article>';
 if(section==='Home'&&!offset)return '<article><small>Community</small><h3>Start a conversation</h3><p>Introduce your work or ask a technical question.</p>'+btn('create','Write a post →')+'</article>';
 if(section==='Marketplace')return '<article class="starter"><h3>No listings yet</h3><p>Share a brief, service or IP core. Keep confidential details private.</p></article>';
 if(section==='Companies'||section==='Profile'&&(!person||person===me.uid)){
   const company=section==='Companies';
   return '<article class="starter"><small>'+(company?'Company directory':'Public portfolio')+'</small><h3>'+(company?'Describe your engineering capabilities':'Add a public portfolio project')+'</h3><p>'+
    (company?'List the design stages your team covers, supported tools and a public example of your work.':'Include your contribution, tools and results. Only include designs and files you have permission to publish.')+'</p>'+
    btn(company?'companyEditor':'create',company?'Create company page':'Add project','','primary')+'</article>';
 }
 const prompts={
 Saved:['Build your reference library','Save a testbench tutorial, shortlist a packaging supplier or keep a role for later.','Academy','Browse courses'],
 Inbox:['No conversations yet','Reply to a design brief to discuss scope, test coverage and delivery with its author.','Marketplace','Explore briefs'],
 Profile:['No projects published','Technical projects will appear here.'],
 Companies:['No companies listed yet','Create a page to showcase your company’s capabilities.'],
 Academy:['No resources yet','Share a course or tutorial to help other members learn.'],
 Careers:['No open roles','Publish an opening to receive private applications.'],
 Industry:['No suppliers listed','Share manufacturing, packaging or testing capabilities.'],
 Marketplace:['No active listings','Describe the work you need or list a service or reusable IP.']
 };
 const [heading,body,dest,label]=prompts[section]||['No more results','Try a different search.'];
 return `<article><h3>${heading}</h3><p>${body}</p>${dest?btn('tab',label,dest):''}</article>`;
}
function reportButton(r){
 return tour||r.owner===me.uid?'':btn('reportView','Report',r.id,'report-link');
}
function listingActions(r,own){
 const responses=r.proposals||[];
 if(own){
  const reviewLabels={Request:'Compare bids',Careers:'Review applicants',Industry:'View enquiries',Service:'View enquiries',IP:'View enquiries'};
  const review=reviewLabels[r.kind]?btn(r.kind==='Request'?'compare':'responses',reviewLabels[r.kind]+' · '+responses.length,r.id):'';
  if(r.review_hold)return review+'<small>Removed from discovery · Contact Help for review</small>'+btn('remove','Delete',r.id);
  return review+(r.assigned?'':btn(r.closed?'reopen':'close',r.closed?'Reopen':'Close',r.id)+btn('remove','Delete',r.id));
 }
 if(responses.length)return btn('thread','Open conversation →',responses[0].id);
 if(r.closed||['Portfolio','Post'].includes(r.kind))return '';
 const labels={Request:'Send proposal →',Careers:'Apply on SAGE',Industry:'Request a quote'};
 return btn(({Request:'bid',Careers:'applyJob',Industry:'rfq'})[r.kind]||'respond',labels[r.kind]||'Contact author →',r.id);
}
function latestReply(r){
 const reply=r.preview?.[0];
 if(section!=='Home'||!reply?.profiles)return '';
 return '<div class="latest-reply"><div class="by">'+face(reply.profiles)+'<b>'+esc(reply.profiles.name)+'</b></div><p>'+esc(reply.body)+'</p>'+btn('comments','View discussion →',r.id)+'</div>';
}
function shareControl(r,own){
 if(r.kind!=='Post'||r.closed||r.repost_of)return '';
 const {total=0,shared=false}=r.sage_share_stats||{};
 const count=total?' · '+total:'';
 if(shared||own)return total?'<span class="share-count">'+icon('Repost')+(shared?'Reposted':'Reposts')+count+'</span>':'';
 return postAction('quotePost','Repost'+count,r.id,'Repost');
}
function entryText(text){
 if(!text||text.length<=260)return '<p>'+esc(text)+'</p>';
 const prefix=Array.from(text).slice(0,230).join('').replace(/\s+\S*$/,'');
 return '<details class="read-entry"><summary><span>'+esc(prefix)+'…</span><b>Read more</b><strong>Show less</strong></summary><p>'+esc(text)+'</p></details>';
}
function card(r){
 if(['Network','Companies'].includes(section))return directory(r);
 if(section==='Inbox')return filters.compare?comparison(r):filters.direct?dmRow(r):conversation(r);
 const own=r.owner===me.uid;
 const label={Request:'Design brief',Academy:r.lesson_count?'Course':'Learning resource',Industry:'Supplier',Careers:'Job opening'}[r.kind]||r.kind;
 const linkLabel={Academy:'Start learning',Careers:'Apply externally',Industry:'Visit supplier',Portfolio:'Explore project'}[r.kind]||'View details';
 return `<article class="entry" data-posted="${esc(r.created_at||'')}" data-kind="${esc(r.kind)}"><div class="by">${face(r.profiles)}<div>${r.companies?btn('companyPosts',r.companies.name,r.company)+(r.companies.reviewed_at?'<small>Company page reviewed</small>':''):btn('person',r.profiles.name,r.owner)}${r.kind==='Post'&&r.profiles.headline?'<span class="by-role">'+esc(r.profiles.headline)+'</span>':''}<time>${r.created_at?esc(stamp(r.created_at)):''}</time></div>${own?'':follow({...r.profiles,id:r.owner})}</div>
 ${r.reason?'<span class="match-reason">'+esc(r.reason)+'</span>':''}
 ${['Marketplace','Academy','Industry'].includes(section)&&['Industry','Request','IP','Service','Academy'].includes(r.kind)?
 `<button type="button" data-action="hubDetail" data-id="${esc(r.id)}" class="role-banner role-${({Request:0,IP:1,Service:3,Academy:1,Industry:2})[r.kind]}"><small>${esc(({IP:'Design IP',Service:'Engineering service'})[r.kind]||label)}${r.closed?' · Closed':''}</small><h3>${esc(r.title)}</h3></button>`:
 r.kind==='Careers'?'<button type="button" data-action="jobDetail" data-id="'+esc(r.id)+'" class="role-banner role-'+Array.from(String(r.id)).reduce((a,c)=>a+c.charCodeAt(0),0)%4+'"><small>'+(r.closed?'Closed':'Job opening')+'</small><h3>'+esc(r.title)+'</h3></button>':`<small class="${r.kind==='Post' &&!r.closed?'post-kind':''}">${esc(label)} ${r.closed?' · Closed':''}</small><h3>${esc(r.title)}</h3>`}${hubDetails(r)}
 ${entryText(r.details)}${listingTerms(r)}${attachments(r)}${external(r.link,linkLabel)}${courseButton(r)}${circuitKey(r)}${reviewLink(r)}
 <footer>${reactions(r)}
 ${r.kind==='Post'?postAction('comments','Comment · '+(r.discussion?.[0]?.count||0),r.id,'Comment'):btn('comments','Comments · '+(r.discussion?.[0]?.count||0),r.id)}
 ${shareControl(r,own)} ${listingActions(r,own)} ${progress(r)}${reportButton(r)}</footer>${latestReply(r)}${quickComment(r)}</article>`;
}
function circuitSummary(row){
 const engine=window.SageLogic,test=engine?.inspect(row);
 if(!test)return '';
 return '<div class="output-strip">'+engine.signature(test)+'<span>'+test.passed+'/'+test.rows.length+' passed</span></div>';
}
function privatePortfolio(portfolio,owner){
 if(!portfolio.items.length)return '<article><h3>'+(owner===me.uid?'Start a private design':'No projects shared with you')+'</h3><p>'+(owner===me.uid?'Build a circuit in Missions. Select reviewers in Silicon Passport.':'Only projects shared with your account appear here.')+'</p></article>';
 const cards=portfolio.items.slice(0,3).map(r=>'<article class="private-card"><small>'+esc(r.projectName?r.title.replace(/^Chip DNA · /,''):'Portfolio')+'</small><h3>'+esc(r.projectName||r.title)+'</h3>'+circuitSummary(r)+'<span class="dna-id">'+esc(window.SageLogic.identity(r))+'</span>'+'<div class="circuit-open">'+(window.SageLogic.inspect(r)?btn('replayPrivate','Replay circuit',r.id):'')+btn('repProject','Reviews',r.id)+'</div></article>');
 if(portfolio.items.length>3)cards.push(btn('passport','View all in Silicon Passport',owner));
 return cards.join('');
}
let homePager;
function continueHome(root,list,rows,more,blend){
 homePager?.disconnect();
 const next=view.querySelector('.inbox-pages [data-action="next"]');
 if(!more||!next||!window.IntersectionObserver){
  if(blend)void window.SagePulse?.blend(list,{complete:true});
  return;
 }
 if(blend)void window.SagePulse?.blend(list);
 next.removeAttribute('data-action');
 next.textContent='Load more posts';
 const seen=new Set(rows.map(r=>r.id)),personalized=forYou(),options={...filters};
 let skip=12;
 const observer=new IntersectionObserver(async entries=>{
  if(!entries.some(e=>e.isIntersecting))return;
  observer.disconnect();
  next.disabled=true;
  next.textContent='Loading posts…';
  try{
   const page=await api('browse',{personalized,view:'Home',offset:skip,owner:null,...options});
   if(!root.isConnected||homePager!==observer)return;
   if(!page.rows.length){
    next.remove();
    if(blend)void window.SagePulse?.blend(list,{complete:true});
    return;
   }
   for(const r of page.rows){
    if(seen.has(r.id))continue;
    seen.add(r.id);
    feedRows.push(r);
    const remainder=list.querySelector('[data-pulse-remainder]');
    if(remainder){
     remainder.insertAdjacentHTML('beforebegin',card(r));
     remainder.previousElementSibling.hidden=next.parentElement.hidden;
    }else{
     list.insertAdjacentHTML('beforeend',card(r));
     list.lastElementChild.hidden=next.parentElement.hidden;
    }
   }
   if(blend)void window.SagePulse?.blend(list,{complete:!page.more});
   if(!page.more){next.remove();return}
   skip+=12;
   observer.observe(next);
  }catch{
   if(!next.isConnected)return;
   next.disabled=false;
   next.textContent='Load more posts';
   if(blend)void window.SagePulse?.blend(list,{complete:true});
  }
 },{rootMargin:'600px 0px'});
 homePager=observer;
 next.onclick=()=>observer.observe(next);
 observer.observe(next);
}
function drawNavigation(counts){
 const composeKey='<button type="button" class="quick-add" data-action="quickAdd" aria-label="Create a post, project or listing"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="2"/></svg><span>Post</span></button>';
 nav.classList?.remove('dock-away');
 nav.style?.setProperty('--dock-slot',String(({Home:0,Network:1,Careers:4})[section]??-1));
 nav.innerHTML=navigation('Home')+navigation('Network')+composeKey+'<button type="button" class="dock-alert" data-action="updates">'+icon('Activity')+'<span>Alerts</span>'+badge((counts.events||[]).filter(e=>e.fresh).length)+'</button>'+navigation('Careers')+navigation('Inbox',counts.unread)+navigation('More');
}
async function render(){
 if(section==='Settings'&&!tour&&me?.profile&&window.sagePreferences){
  homePager?.disconnect();feedRows=[];visiblePeers=[];
  showTools();drawNavigation(center);
  view.setAttribute('data-area','Settings');
  window.sagePreferences.render(view,me.profile,face,esc);
  syncNavigation();
  if(history.state?.sageSection!=='Settings')history.pushState({sageSection:'Settings'},'','/app/?settings=1');
  else if(!location.search.includes('settings=1'))history.replaceState(history.state,'','/app/?settings=1');
  window.scrollTo(0,0);
  return;
 }
 // Pulse and industry discussions use the public wire, never a member listing.
 const publicFeed=section==='Home'&&filters.news&&!tour;
 const profile=section==='Profile',owner=profile?(person||me.uid):null;
 const privateView=profile&&(me.cohort||me.privateCircuits);
 const [listing,portfolio,member,identity]=await Promise.all([
  publicFeed?{rows:[],more:false,counts:center}:api('browse',{personalized:section==='Home'&&forYou(),view:profile?'Portfolio':section,offset,owner,...filters}),
  privateView?api('passport',{id:owner,skip:0}):null,
  profile&&person?api('person',{id:owner}):null,
  profile&&!tour&&window.identityJourney?api('setup',{op:'handle',id:owner}).catch(()=>null):null
 ]);
 const p=profile?(person?member?.profile:me.profile):null;
 if(p&&identity)p.handle=identity.handle;
 if(profile&&!p){person=null;section='Network';filters={};notice('This member profile is unavailable.');return render();}
 if(privateView&&(section!=='Profile'||owner!==(person||me?.uid)))return;
 const {rows,more,counts={},spotlight,background,brief}=listing;
 if(section==='Home'&&(forYou()||filters.explore))me.profile.privateTerms=spotlight?.keywords||[];
 currentBrief=brief||null;profileHistory=background||[];center=counts;feedRows=rows;showTools();
 drawNavigation(counts);
 let action='';
 if(section==='Inbox')action=btn('tab','New message','Network','primary');
 else if(profile&&owner===me.uid)action=btn('edit','Edit profile','','primary');
 else if(profile)action=follow(p)+dmButton(owner);
 else if(section==='Companies')action=btn('companyEditor',me.company?'Manage company':'Add company +','','primary');
 else if(options[section]&&!profile&&section!=='Home')action=btn('create',({Marketplace:'Create listing',Academy:'Publish',Careers:'Post role',Industry:'List supplier'})[section]+' +','','primary');
 if(profile&&!tour)action+=btn('shareProfile','Share profile',owner);
 if(section==='Companies'&&!tour)action+=btn('orgHub','Engineering teams');
 if(section==='Network'&&!tour)action+=btn('repFind','Endorsements');
 if(section==='Marketplace')action+=btn('projects','My projects');
 const home=section==='Home',title=p?p.name:filters.compare?'Compare proposals':filters.projects?'My projects':section;
 const heading=home?'':'<div class="section-head '+(profile?'profile-head cover-'+(covers.includes(p.cover)?p.cover:covers[Array.from(String(owner)).reduce((n,c)=>n+c.charCodeAt(0),0)%covers.length]):'')+'">'+(p?face(p):workspaceMark(section))+'<div class="identity"><h1>'+esc(title)+'</h1>'+(profile?'<p>'+esc(p.headline)+'</p>':'')+'</div><div class="section-actions">'+action+'</div></div>';
 const shelf=resourceShelf();
 visiblePeers=profile?[p]:section==='Network'?rows:[];
 const body=profile&&me.cohort?privatePortfolio(portfolio,owner):home?(!offset&&!filters.explore&&(forYou()||filters.latest)&&!tour?'<section class="edition" id="ed-home" hidden></section>':'')+community(rows,spotlight):rows.map(profile?projectTile:card).join('')||(!shelf?empty():'');
 view.setAttribute?.('data-area',section);
 view.innerHTML=(tour?guide():studyBar())+heading+
 (home?'<div class="stream home">'+feedIdentity(spotlight)+'<div class="timeline">'+(filters.explore?'':overview())+feedTools()+returnStrip():'')+
 (p?professionalProfile(p,owner===me.uid,privateView&&!me.cohort?'<section class="circuit-shelf"><h2>Private circuits</h2>'+privatePortfolio(portfolio,owner)+'</section>':''):'')+
 (section==='Inbox'&&!filters.direct&&!filters.compare?searchBar().replace('</div>','</div><details class="inbox-filter" '+(filters.stage||filters.turn?'open':'')+'><summary>Filter</summary>')+'</details>':searchBar())+(section==='Network'?networkTopics():'')+supplierSheet(rows)+'<div class="grid'+(profile?' project-gallery':'')+'">'+body+'</div>'+
 '<div class="row inbox-pages">'+(offset?btn('prev','← Previous'):'')+(more&&!filters.news?btn('next','Next →'):'')+'</div>'+
 (p?'<div class="profile-records">'+timeline('Experience',owner===me.uid)+timeline('Education',owner===me.uid)+'</div>'+(profileHistory.length?'<p class="record-note">Experience and education are provided by the member.</p>':''):'')+
 (home?'</div>'+socialColumn(rows,spotlight)+'</div><details class="member-tools"><summary>My activity and suggestions</summary>'+sidebar(spotlight||{})+'</details>':'')+shelf;
 homePager?.disconnect();
 const stream=home&&!tour&&view.querySelector?.('#ed-home');
 if(stream)void Promise.resolve(window.SageEditions?.mount(stream,me.profile,Boolean(filters.latest))).then(()=>{
  if(!stream.isConnected)return;
  const list=stream.querySelector('.ed-list');
  const blend=forYou();
  if(list||blend)continueHome(stream,list||stream.parentElement,rows,more,blend);
 });
 if(home&&!tour&&filters.news&&!filters.discussions)void window.SagePulse?.mount(view.querySelector('[data-pulse]'));
 if(home)void populateNews(view.querySelector?.('.wire'));
 syncNavigation();
 if(window.history?.pushState&&pendingSection===null){
  const last=history.state?.sageSection;
  if(!last)history.replaceState({sageSection:section},'');
  else if(last!==section)history.pushState({sageSection:section},'',last==='Settings'?'/app/':location.href);
 }
 if(!modal.open)window.scrollTo(0,0);
}
function syncNavigation(){
 const tabs=nav.querySelectorAll?.('button[data-id]');
 if(!tabs?.length)return;
 const destination=Array.from(tabs).find(b=>b.dataset.id===section);
 const menu=nav.querySelector('.all-menu');
 const active=destination?.offsetWidth?destination:menu;
 if(!active)return;
 for(const b of tabs){
  b.classList.toggle('active',b===active);
  if(b===active)b.setAttribute('aria-current','page');
  else b.removeAttribute('aria-current');
 }
 if(active===menu)menu.setAttribute('aria-label','Explore, viewing '+section);
 else menu?.setAttribute('aria-label','Explore SAGE');
 nav.scrollLeft=Math.max(0,active.offsetLeft-nav.offsetLeft-24);
}
window.addEventListener('resize',syncNavigation);
function safeSection(state){
 return Object.hasOwn(sections,state?.sageSection)?state.sageSection:'Home';
}
let pendingSection=null;
function restoreSection(){
 if(busy||!me?.profile||pendingSection===null)return;
 const destination=pendingSection;pendingSection=null;
 modal.close();
 run(()=>act('tab',destination));
}
window.addEventListener('popstate',e=>{
 if(!me?.profile)return;
 pendingSection=safeSection(e.state);
 restoreSection();
});
let sharedMember=!tour&&typeof location!=='undefined'?new URLSearchParams(location.search).get('member'):null;
let settingsRequested=!tour&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('settings')==='1';
let supportRequested=!tour&&typeof location!=='undefined'&&new URLSearchParams(location.search).get('help')==='1';
async function start(){
 if(signOutPending())return accessFailure(true);
 if(window.identityJourney&&location.hostname==='cohort.sage-private-cohort-fteb.pages.dev'&&new URLSearchParams(location.search).get('preview')==='1')return window.identityJourney.preview();
 me=await api('state');cohort=me.cohort===true;
 account.innerHTML=tour?btn('updates','Activity')+btn('restart','Reset tour'):(me.admin?'<a href="/founder/">Founder dashboard</a>':'')+btn('help','Help')+btn('logout','Sign out');
 if(!tour&&me.mfaAvailable&&!me.profile&&settingsRequested){
  history.replaceState(null,'','/app/?settings=1');
  document.title='Account security · SAGE';
  view.innerHTML='<section class="access-screen" data-screen="security" aria-labelledby="access-title">'+
   '<h1 id="access-title">Account security</h1><p class="access-intro">You can protect your sign-in before completing your SAGE profile.</p>'+
   '<p id="access-note" role="status"></p>'+btn('mfaStatus','Two-factor authentication','','primary')+
   '<p><a href="/app/">Continue to profile setup</a></p>'+btn('logout','Sign out')+'</section>';
  return;
 }
 if(!me.profile&&!tour&&window.identityJourney)return window.identityJourney.resume();
 if(!me.profile){document.title='Member profile · SAGE';view.innerHTML=onboarding();window.scrollTo(0,0);}
 else {
   if(window.history?.state?.sageSection)section=safeSection(history.state);
   if(settingsRequested&&window.sagePreferences){
    settingsRequested=false;section='Settings';filters={};person=null;
    history.replaceState({sageSection:'Settings'},'','/app/?settings=1');
   }
   if(sharedMember&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(sharedMember)){
     person=sharedMember.toLowerCase();sharedMember=null;section='Profile';filters={};offset=0;
     history.replaceState(null,'','/app/');
   }
   await render();startInbox();
   if(studyKey&&typeof history!=='undefined')history.replaceState(null,'','/app/');
   if(studyKey&&(me.study?.active||me.admin))studyKey=null;
   if(studyKey&&!me.admin&&!supportRequested)studyPanel();
 }
 if(supportRequested){supportRequested=false;await support();}
}
async function act(action,id,data){
 if(action.startsWith('mfa')&&!tour)return window.sageMfa.act(action,id,data);
 switch(action){
  case 'setupEdit':case 'setupGoal':case 'setupTopic':case 'setupNext':case 'setupRoute':
  case 'setupBack':case 'setupDiscard':case 'setupPause':
   return window.identityJourney.act(action,id,data);
 }
 switch(action){
 case 'replayPrivate':{
  if(tour||!(me?.cohort||me?.privateCircuits))return;
  const r=await api('reputation',{op:'project',id});
  return chipExplorer.inspect({...r,kind:'Portfolio',profiles:{name:r.owner===me.uid?me.profile.name:'Project owner'}});
 }
 case 'plans':case 'planAction':if(!tour)return planUI.handle(action,id);return;
 case 'intel':case 'intelApply':case 'intelHide':case 'intelRestore':case 'intelSave':case 'intelRole':case 'intelAnalyze':case 'intelBack':case 'intelPerson':case 'intelPost':
  if(!tour)return intelligenceUI.handle(action,id);
  return;
 case 'orgHub':case 'orgNew':case 'orgRecruit':case 'orgSend':case 'orgCreate':case 'orgAccept':case 'orgDecline':case 'orgRemove':case 'orgLeave':case 'orgAssign':case 'orgDecide':
  if(!tour)return orgUI.handle(action,id,data);
  return;
 case 'teamList':case 'teamChoose':case 'teamPage':case 'teamNew':case 'teamCreate':case 'teamInvite':case 'teamAccept':case 'teamDecline':
 case 'teamOpen':case 'teamRevision':case 'teamNotes':case 'teamNote':case 'teamRemove':case 'teamDelete':case 'teamLeave':
 case 'teamEdit':case 'teamResume':case 'teamPin':case 'teamUndo':case 'teamGate':case 'teamCompare':case 'teamRebase':case 'teamSave':
  if(!tour)return teamUI.handle(action,id,data);
  return;
 case 'dnaBrowse':case 'dnaPage':case 'dnaPick':case 'dnaCompare':case 'dnaPair':case 'dnaSingle':case 'dnaReturn':case 'dnaPerson':case 'toggleLogic':
  if(!tour)return chipExplorer.handle(action,id);
  return;
 case 'repPerson':case 'repHistory':case 'repProject':case 'repFind':case 'repSearch':case 'repWrite':case 'repRemove':case 'repReport':
  if(!tour)return reputationUI(action,id,data);
  return;
 }
 if(!tour&&typeof missionUI!=='undefined'&&['projectAccess','grantReviewer','revokeReviewer','competitions','board','arenaProfile','hostForm','hostRound','endRound','leaveRound','enterRound','missions','passport','passportPage','buildLogic','addGate','undoGate','publishLogic','inspectLogic'].includes(action))return missionUI.handle(action,id,data);
 switch(action){
 case 'feedReply':{
   if(!data.message.trim())return notice('Write a comment first.');
   const y=window.scrollY;
   await api('comment',{id,message:data.message.trim()});replyDrafts.delete(id);
   await render();window.scrollTo(0,y);return;
 }
 case 'topicSearch':filters={search:id};offset=0;break;
 case 'hidePrompt':promptHidden=true;$('.sage-prompt')?.remove();return;
 case 'nextPrompt':{
  const panel=$('.prompt-body');
  panel.innerHTML=promptBody((Number(id)+1)%prompts.length);
  panel.querySelector('[data-action=nextPrompt]').focus({preventScroll:true});return;
 }
 case 'answerPrompt':{
  if(section!=='Home'||!prompts[id])return;
  const [,,question,guide]=prompts[id];
  await act('create');
  $('#editor [name=title]').value=question;
  const details=$('#editor [name=details]');
  details.placeholder=guide;details.focus();return;
 }
 case 'composeExtra':{
   await act('create');
   if(id==='code'){
    $('.attachments details').open=true;$('#editor [name=snippet]').focus();
   }else if(id==='photo')$('#editor [name=attachment]').click();
   else {const title=$('#editor [name=title]');title.placeholder='What would you like to ask the community?';title.focus();}
   return;
 }
 case 'newsTopic':filters.topic=id;paintNews($('.wire'));return;
 case 'retryNews':return populateNews($('.wire'));
 case 'discussStory':{
   const story=wireCache?.[Number(id)];
   if(!story)return;
   await act('create');
   $('#editor [name=link]').value=story.url;
   $('#editor [name=title]').value=story.title.slice(0,120);
   $('#editor [name=details]').focus();return;
 }
 case 'hideNotice':return $('#dm-notice')?.remove();
 case 'dmList':$('#dm-notice')?.remove();modal.close();section='Inbox';offset=0;filters={direct:true};break;
 case 'listings':filters={};offset=0;break;
 case 'peerTopic':
   if(section!=='Network')return;
   filters=filters.search===id?{}:{search:id};offset=0;break;
 case 'suggestIntro':{
   const input=$('form[data-action=dmSend] textarea'),topic=introTopic(id);
   if(!input||!topic||chatLog()?.dataset.peer!==id)return;
   if(!input.value){
    input.value='Hi! I saw we both listed '+topic+'. What part of it are you working on right now?';
    input.dispatchEvent(new Event('input',{bubbles:true}));
   }
   input.focus();return;
 }
 case 'dm':return direct(id);
 case 'dmOlder':return direct(id,'open','',directPage+30);
 case 'dmNewer':return direct(id,'open','',Math.max(0,directPage-30));
 case 'dmSend':return direct(id,'send',data.message);
 case 'dmBlock':if(confirm('Block new direct messages with this member? Your conversation history will remain.'))return direct(id,'block');return;
 case 'dmUnblock':return direct(id,'unblock');
 case 'dmReport':await support();$('#editor [name=topic]').value='Report abuse';$('#editor textarea[name=message]').value='Direct message from member '+id+' · ';return;
 case 'skill':{
   const input=$('input[name=skills]');
   const tags=input.value.split(',').map(s=>s.trim()).filter(Boolean);
   if(!tags.some(t=>t.toLowerCase()===id.toLowerCase()))tags.push(id);
   if(tags.join(', ').length<=240)input.value=tags.join(', ');
   input.focus();return;
 }
 case 'account':{
 const p=me.profile
 const item=(key,label)=>'<button type="button" data-action="navigate" data-id="'+key+'">'+icon(key)+'<span>'+esc(label||key)+'</span></button>'
 return openEditor('<div class="member-panel"><button type="button" class="member-summary" data-action="navigate" data-id="Profile">'+face(p)+'<strong>'+esc(p.name)+'</strong><span>'+esc(p.headline||'')+'</span><small>'+esc(p.location||'')+'</small><b>View profile →</b></button>'+
 (me.company?'<button class="company-link" data-action="companyEditor">'+icon('Companies')+'<span>'+esc(me.company.name)+'</span></button>':'')+
 '<section>'+item('Saved','Saved items')+item('Inbox','Messages')+(tour?'':item('Settings'))+'</section><section><h3>Explore SAGE</h3>'+item('Academy')+item('Marketplace')+item('Careers')+item('Industry')+item('Companies')+'</section>'+
 '<details><summary>Engineering tools</summary>'+labActions()+'</details>'+
 (tour?btn('restart','Reset tour'):(me.admin?'<a href="/founder/">Founder dashboard ↗</a>':'')+btn('help','Help & privacy')+btn('logout','Sign out'))+'</div>');
 }
 case 'logicInput':{
  const panel=view.querySelector('.logic-sample'),key=panel.querySelector('[data-id="'+id+'"]');
  key.setAttribute('aria-pressed',key.getAttribute('aria-pressed')==='true'?'false':'true');
  key.textContent=id+'  '+(key.getAttribute('aria-pressed')==='true'?1:0);
  const on=panel.querySelectorAll('[aria-pressed=true]').length===1;
  panel.querySelector('output').textContent='Y = '+Number(on);return;
 }
 case 'findAll':return openEditor('<h2>Search SAGE</h2>'+form('findResults','<input type="search" aria-label="Search SAGE" name="term" required maxlength="64" placeholder="Search by keyword">'+choice('area','Search in',[['Home','Posts'],['Network','People'],['Marketplace','Marketplace'],['Academy','Academy'],['Careers','Jobs']],'Home'),'Search'));
 case 'findResults':modal.close();section=data.area;filters={search:data.term.trim()};offset=0;person=null;break;
 case 'quickAdd':return openEditor('<h2>Create</h2><div class="app-create">'+[['Home','Post'],['Profile','Project'],['Marketplace','Marketplace listing']].map(([k,label])=>'<button data-action="makeNew" data-id="'+k+'">'+icon(k)+label+'</button>').join('')+'</div>');
 case 'makeNew':modal.close();if(section!==id||person||Object.keys(filters).length)await act('tab',id);return act('create');
 case 'menu':return openEditor('<section class="app-discover"><h2>Explore SAGE</h2>'+(tour?'':'<button class="explore-lab" data-action="dnaBrowse">Chip DNA <span>Explore circuits ↗</span></button>')+'<div class="all-sections">'+
 ['Network','Marketplace','Academy','Careers','Companies','Industry','Saved','Profile','Inbox','Home',...(tour?[]:['Settings'])].map(k=>'<button type="button" data-action="navigate" data-id="'+k+'">'+icon(k)+k+'</button>').join('')+'</div><div class="app-extra">'+labActions()+'</div></section>');
 case 'searchToggle':{
   const form=$('.stream form[role=search]'),toggle=$('[data-action=searchToggle]');
   const visible=form.classList.toggle('expanded');
   toggle.setAttribute('aria-expanded',String(visible));
   if(visible)form.querySelector('input').focus();
   return;
 }
 case 'navigate':modal.close();return act('tab',id);
 case 'updates':return updates();
 case 'unreadActivity':return updates(true);
 case 'refreshActivity':return updates(id==='unread');
 case 'activityFilter':return activityPanel(id==='unread');
 case 'seen':await api('seen',{asof:center.asof});return updates(id==='unread');
 case 'openInbox':modal.close();return act('tab','Inbox');
 case 'openRepost':modal.close();return act('showPost',id);
 case 'openDiscussion':return comments(id);
 case 'bookmark':case 'library':{
   const y=window.scrollY;
   await api('library',{id,status:action==='bookmark'?'Saved':data.status});
   await render();window.scrollTo(0,y);return;
 }
 case 'feed':filters=id==='explore'?{explore:true}:id==='latest'?{latest:true}:id==='news'?{news:true}:id==='discussions'?{news:true,discussions:true}:id==='following'?{following:true}:id==='mine'?{mine:true}:{};offset=0;break;
 case 'showPost':filters={entryId:id};section='Home';offset=0;break;
 case 'pipeline':filters={...filters,stage:data.stage};offset=0;break;
 case 'clearAttachment':{
   const file=$('[name=attachment]');file.value='';file.dispatchEvent(new Event('input',{bubbles:true}));return;
 }
 case 'quotePost':{
   const r=feedRows.find(r=>r.id===id);
   return openEditor('<h2>Repost with your thoughts</h2><blockquote class="original">'+esc(r.title)+'</blockquote>'+form('repost',field('message',tour?'Your perspective · at least 10 characters':'Add your thoughts (optional)',600,tour?10:0,'','area'),'Repost',id));
 }
 case 'repost':await api(action,{...data,id});modal.close();pendingConfirmation='Reposted to the member feed.';return act('feed','latest');
 case 'chooseReaction':{
   const row=feedRows.find(r=>r.id===id),current=row.liked?.[0]?.reaction||(row.liked?.length?'Like':'');
   return openEditor('<h2>React to this post</h2><div class="reaction-list">'+['Like','Insightful','Helpful','Celebrate'].map(v=>btn('react',v,id,v===current?'reacted':'')).join('')+'</div>'+(current?btn('removeReaction','Remove reaction',id):''));
 }
 case 'removeReaction':case 'react':{
   const y=window.scrollY;
   if(action==='react'){
    const row=feedRows.find(r=>r.id===id);
    await api('react',{id,reaction:data.reaction,replace:Boolean(row.liked?.length)});
   }else await api('unlike',{id});
   modal.close();await render();window.scrollTo(0,y);return;
 }
 case 'replyTo':{
   const parent=threadRows.find(r=>r.id===id);
   const f=$('form[data-action=comment]');
   f.dataset.parent=id;
   f.querySelector('label').firstChild.textContent='Reply to '+parent.profiles.name;
   if(!f.querySelector('[data-action=cancelReply]'))f.insertAdjacentHTML('beforeend',btn('cancelReply','Cancel reply'));
   f.querySelector('textarea').focus();return;
 }
 case 'cancelReply':{
   const f=$('form[data-action=comment]');delete f.dataset.parent;
   f.querySelector('label').firstChild.textContent='Your comment';
   f.querySelector('[data-action=cancelReply]').remove();return;
 }
 case 'comments':return comments(id);
 case 'commentPage':return comments(discussionId,Number(id));
 case 'comment':case 'removeComment':
   if(action==='removeComment'&&!confirm('Remove this comment?'))return;
   await api(action,{...data,id});await comments(discussionId);return render();
 case 'like':case 'unlike':case 'follow':case 'unfollow':{
   const y=window.scrollY;await api(action,{id});await render();window.scrollTo(0,y);return;
 }
 case 'studyOpen':return studyPanel();
 case 'studyDismiss':studyKey=null;modal.close();return render();
 case 'studyJoin':
   me.study=await api('study',{op:'join',invite:studyKey,track:data.track,consent:data.consent});
   studyKey=null;await render();return studyPanel();
 case 'studyTry':modal.close();return act('tab',studyTasks[me.study.track][0]);
 case 'studyAnswer':
   me.study=await api('study',{op:'answer',outcome:data.outcome,device:data.device,ease:Number(data.ease),note:data.note});
   modal.close();pendingConfirmation='Feedback saved. Thank you for testing SAGE.';return render();
 case 'studyLeave':
   if(!confirm('Permanently remove your study response and leave the study?'))return;
   me.study=await api('study',{op:'leave'});studyKey=null;modal.close();pendingConfirmation='Study response removed.';return render();
 case 'tourMap':
   if(!tour)return;
   return openEditor('<h2>Explore SAGE</h2><p>Fictional members and listings. Changes stay in this tab and reset when you reload.</p><div class="tour-map">'+
    stops.map(([dest,title],i)=>btn('navigate',(i+1)+' · '+title,dest)).join('')+'</div>'+
    btn('tourCompare','Compare sample proposals →','','primary'));
 case 'tourCompare':
   if(!tour)return;
   modal.close();return act('compare','mine');
 case 'reportView':{
   const row=feedRows.find(r=>r.id===id);
   if(!row||row.owner===me.uid||tour)return;
   return openEditor('<small>Private report</small><h2>Report this item</h2><p>'+esc(row.title)+'</p><p>The founder can see your identity and the reported item. The author won’t see your report. Leave out passwords, private messages and confidential designs.</p>'+
     form('reportEntry',field('message','What should we review?',1000,5,'','area'),'Send report',id));
 }
 case 'reportEntry':await api('reportEntry',{id,message:data.message});modal.close();return;
 case 'verifyMailboxView':
   if(tour||!me||me.admin)return;
   openEditor('<small>Account security</small><h2>Enable email recovery</h2>'+
    '<p>Use your original sign-in email. Resend will deliver a code to that inbox. Your private recovery code will still work.</p>'+
    '<form method="post" data-action="confirmMailbox" id="mail-check">'+
    '<label>Sign-in email<input type="email" name="username" autocomplete="username" maxlength="254" required></label>'+
    '<label>Current password · required to send a code<input id="mail-password" type="password" maxlength="72" autocomplete="current-password"></label>'+
    (me.mfaVerified?window.sageMfa.challenge((await api('mfaStatus')).factors,true):'')+
    btn('sendCode','Email me a code','enroll')+'<p id="delivery" role="status" aria-atomic="true"></p>'+
    '<label>8-digit email code<input id="mail-otp" name="emailCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" maxlength="8" required></label>'+
    '<p class="hint">Enter the latest code here within 10 minutes. Re-enter your password only if you need another code.</p>'+
    '<button class="primary">Verify email</button></form>');
   renderMailWait();return;
 case 'confirmMailbox':{
   if(tour||!me||me.admin)return;
   const result=await api('confirmMailbox',{username:data.username,emailCode:data.emailCode});
   if(result.verified){
    mailWaits.delete('enroll:'+data.username.trim().toLowerCase());
    openEditor('<small>Account security</small><h2>Email recovery enabled</h2><p role="status">You can now choose Recover account at sign-in and request an email code. Your password and private recovery code are unchanged.</p>'+btn('help','Back to Help'));
   }
   return;
 }
 case 'rotateView':
   if(tour||!me||me.admin)return;
   return openEditor('<small>Account security</small><h2>Replace recovery code</h2><p>Save any drafts first. Your old code and earlier sessions will stop working. Your password stays the same.</p>'+
    form('replaceCode','<label>Current password<input type="password" name="password" required autocomplete="current-password" maxlength="72"></label>'+
      (me.mfaVerified?window.sageMfa.challenge((await api('mfaStatus')).factors):''),'Replace my code'));
 case 'replaceCode':{
   if(tour||!me||me.admin)return;
   const result=await api('replaceCode',{password:data.password,...(me.mfaVerified?{otp:data.otp,factor:data.factor}:{})});
   gate();return saveCode(result,'',true);
 }
 case 'logoutAll':
   if(!confirm('Sign out on all devices and discard unsaved drafts?'))return;
   await api('logoutAll');studyKey=null;invitedGoal='Explore';gate();notice('Signed out on all devices.');return;
 case 'restart':return location.reload();
 case 'security':{
   await support();
   const details=modal.querySelector('.sessions');
   if(details){details.open=true;details.querySelector('summary').focus();details.scrollIntoView({block:'start'});}
   return;
 }
 case 'help':return support();
 case 'request':await api('request',data);return support();
 case 'sendCode':return requestMailCode(id);
 case 'signup':history.replaceState(null,'','/app/?join=1');return gate('register');
 case 'recoverView':history.replaceState(null,'','/app/?recover=1');return gate('recover',id==='signup-email'?$('input[name=username]').value.trim():$('form[data-action=login] input[name=email]')?.value?.trim()||'');
 case 'register':case 'recover':return saveCode(await api(action,{...data,accepted:data.accepted==='on'}),data.username,action==='recover');
 case 'copyCode':
   try{await navigator.clipboard.writeText($('#recovery').textContent);$('#copied').textContent='Copied. Save it somewhere private.';}
   catch{$('#copied').textContent='Select the code above and copy it manually.';}return;
 case 'continueProfile':return act('retryStart');
 case 'toLogin':return gate('login',$('.access-save .identity')?.textContent.replace(/^@/,'')||'');
 case 'launch':{
   const [,destination,,first]=goals[me.profile.goal]||goals.Explore;
   if(first==='companyEditor'){await act('tab',destination);return act('companyEditor');}
   return act(first,destination);
 }
 case 'gate':history.replaceState(null,'','/app/');return gate('login',id==='signup-email'||id==='recovery-user'?$('input[name=username]').value.trim():'');
 case 'googleStart':{
  const {url}=await api(action,{accepted:data.accepted==='on'});
  location.assign(url);
  return;
 }
 case 'login':{
  const result=await api(action,data);
  if(result?.mfaRequired)return window.sageMfa.prompt(result.factors);
  history.replaceState(null,'','/app/');
  // The password was accepted. Recover the session without submitting it again.
  try{return await start();}
  catch(error){
   if(error.status===401)return notice('We couldn’t keep you signed in. Allow cookies for SAGE and try again.');
   return accessFailure(false);
  }
 }
 case 'activate':{const r=await api(action,data);gate();return notice(r.message);}
 case 'retryStart':try{return await start();}catch(e){return startupError(e);}
 case 'logout':
   studyKey=null;invitedGoal='Explore';
   signOutPending(true);
   try{await api(action);}
   catch(e){
     if(!e.localSignOut)return accessFailure(true);
     signOutPending(false);gate();notice(e.message);return;
   }
   signOutPending(false);gate();return;
 case 'companyEditor':return openEditor(companyForm(me.company));
 case 'mine':filters={mine:true};section='Home';offset=0;break;
 case 'companyPosts':filters={companyId:id};section='Home';offset=0;break;
 case 'save':{const y=window.scrollY;await api('track',{id,status:'Saved'});await render();window.scrollTo(0,y);return;}
 case 'track':await api('track',{id,status:data.status});offset=0;break;
 case 'stage':await api('stage',{id,stage:data.stage});await thread(id);await render();return;
 case 'shareProfile':{
   const link=location.origin+'/app/?member='+encodeURIComponent(id);
   openEditor('<small>Members only</small><h2>Share profile</h2><p>People need to sign in to SAGE to view this profile.</p><label>Profile link<input readonly id="member-link" value="'+esc(link)+'"></label>'+btn('copyMember','Copy link','','primary'));
   return;
 }
 case 'copyMember':{
   const link=$('#member-link');
   try{await navigator.clipboard.writeText(link.value);showConfirmation('Profile link copied.');}
   catch{link.select();notice('Copy the selected link.');}return;
 }
 case 'historyAdd':return historyForm(id);
 case 'historyEdit':{
   const item=profileHistory.find(row=>row.id===id);
   return historyForm(item.category,item);
 }
 case 'historyDelete':
   if(!confirm('Remove this record from your profile?'))return;
   await api(action,{id});return render();
 case 'projectEditor':return projectForm(feedRows.find(row=>row.id===id));
 case 'edit':return openEditor(profileEditor(me.profile));
 case 'hubTab':filters={shelf:id,mine:id==='mine'};offset=0;break;
 case 'hubSearch':filters={shelf:filters.shelf,mine:filters.mine,search:data.search.trim(),track_type:data.track_type,track_mode:data.track_mode,courses:data.courses==='on'};offset=0;break;
 case 'marketType':filters={...filters,category:id};offset=0;break;
 case 'marketSearch':filters={category:filters.category,search:data.search,market_area:data.market_area,unit:data.unit,sort:data.sort,firms:data.firms==='on',mine:data.mine==='on'};offset=0;break;
 case 'compare':section='Inbox';filters={compare:true,entryId:id};offset=0;break;
 case 'orderBids':filters={...filters,sort:data.sort,shortlist:data.shortlist==='on'};offset=0;break;
 case 'toggleShortlist':{
   const bid=feedRows.find(r=>r.id===id);
   await api('stage',{id,stage:bid.stage==='New'?'Shortlisted':'New'});break;
 }
 case 'projectFilter':filters={projects:true,turn:data.turn};offset=0;break;
 case 'create':
 if(section==='Home')return openEditor('<section class="post-editor"><div class="by">'+face(me.profile)+'<div><strong>'+esc(me.profile.name)+'</strong><small>Visible to members</small></div></div>'+
 form('publish','<input type="hidden" name="kind" value="Post">'+(me.company?choice('company','Publish as',[['no','My profile'],['yes',me.company.name]],'no'):'')+
 '<input name="title" aria-label="Post title" placeholder="Give your post a title" minlength="4" maxlength="120" required>'+
 '<textarea name="details" aria-label="Post content" placeholder="What are you working on?" rows="5" minlength="10" maxlength="1600" required></textarea>'+
 postExtras()+(tour?'':'<details><summary>Add a link</summary>'+field('link','Resource URL',500,0,'','url')+'</details>')+'<small>Keep confidential work private.</small>','Post')+'</section>');
 if(section==='Marketplace')return createListing();if(section==='Profile')return projectForm();return openEditor(`<small>${section}</small><h2>${hubs[section]?.[4]||'Share with members'}</h2><p>${({Home:'Ask a question or share a milestone.',Marketplace:'Outline scope, deliverables, timeline and how success will be measured.',Profile:'Describe the challenge, your contribution, tools and outcome.',Academy:'Describe prerequisites and learning outcomes.',Careers:'Include location and requirements. Members can apply privately here.',Industry:'Describe capabilities, location and service constraints.'})[section]} Only share nonconfidential information.</p>`+
 form('publish',`${me.company&&section!=='Profile'?`<label>Publish as<select name="company"><option value="no">My profile</option><option value="yes">${esc(me.company.name)}</option></select></label>`:''}<label>Type<select name="kind">${options[section].map(k=>`<option>${k}</option>`).join('')}</select></label>`+field('title','Title',120,4)+hubFields()+field('details','Details (10 characters minimum)',1600,10,'','area')+(section==='Home'?postExtras():'')+(section==='Academy'?'<p>For a course, write each lesson title on its own line followed by its text. Separate lessons with --- on a line by itself. Leave blank to share a resource.</p>'+field('lessons','Course content · up to ten lessons',16000,0,'','area'):'')+(tour?'':field('link','Resource or application link (optional)',500,0,'','url')),'Publish'));
 case 'responses':section='Inbox';filters={entryId:id};offset=0;break;
 case 'projects':section='Inbox';filters={projects:true};offset=0;break;
 case 'course':return course(id,-1);
 case 'lesson':return course(id,Number(data.step));
 case 'verifyPage':case 'unreview':{
   const [company,revision]=id.split('|'),approve=action==='verifyPage';
   if(!confirm(approve?'Have you independently checked the company website and manager affiliation? This marks the page as reviewed for members.':'Remove the reviewed label from this company?'))return;
   await api('reviewCompany',{id:company,revision,approve});break;
 }
 case 'simulateDelivery':if(!tour)return;await api(action,{id});await thread(id);return render();
 case 'downloadDelivery':return downloadDelivery(id);
 case 'award':case 'milestone':{
   if(action==='award'&&!confirm('Select this proposal? This closes the brief and declines the other bids. SAGE does not process payments or sign contracts.'))return;
   if(data?.operation==='approve'&&!confirm('Approve this milestone? This decision advances the project and cannot be undone.'))return;
   const file=await readDelivery(data?.delivery);
   await api('project',{id,operation:data?.operation||'select',expected:Number(data?.expected||0),note:data?.note||'',file});
   await thread(id);return render();
 }
 case 'bid':return openEditor('<small>Marketplace / Private</small><h2>Submit a proposal</h2>'+listingTerms(feedRows.find(r=>r.id===id))+'<p>Quote the total price and delivery time. Agree on contracts and payments separately.</p>'+
  form('reply','<div class="quote"><label>Currency'+choice('currency','Currency',units,feedRows.find(r=>r.id===id)?.price_unit)+'</label><label>Price<input name="amount" type="number" step="0.01" min="0.01" max="999999999.99" required></label><label>Days<input name="days" type="number" min="1" max="1095" required></label></div>'+
   field('plan','Milestones · one per line, up to six',730,3,'','area')+field('message','Approach and acceptance criteria',1200,10,'','area'),'Send proposal',id));
 case 'hubDetail':{
  const item=feedRows.find(row=>row.id===id);
  if(!item)return;
  const link={Industry:'Visit supplier',Academy:'Start learning'}[item.kind]||'View details';
  return openEditor(`<div class="hub-reader"><small>${esc(item.companies?.name||item.profiles?.name||item.kind)}</small><h2>${esc(item.title)}</h2>${hubDetails(item)}<p>${esc(item.details||'')}</p>${listingTerms(item)}${attachments(item)}
  <div class="hub-buttons">${item.closed?'<small>Closed</small>':external(item.link,link)+courseButton(item)+(item.owner===me.uid?'':listingActions(item,false))}</div></div>`);
 }
 case 'jobDetail':{
  const job=feedRows.find(r=>r.id===id&&r.kind==='Careers')
  if(!job)return
  return openEditor('<small>'+esc(job.companies?.name||job.profiles?.name||'Job opening')+'</small><h2>'+esc(job.title)+'</h2>'+hubDetails(job)+'<p>'+esc(job.details)+'</p>'+(job.closed?'<p>Closed</p>':external(job.link,'Apply externally')+(job.owner!==me.uid?(!job.proposals?.length&&!job.link?btn('applyJob','Apply on SAGE',id,'primary'):''):'')))
 }
 case 'applyJob':return openEditor('<h2>Apply privately</h2>'+hubDetails(feedRows.find(r=>r.id===id)||{})+'<p>Only the listing owner can read your application in SAGE. Check the sharing settings on your CV link.</p>'+
  form('reply',field('portfolio_url','CV or portfolio link (HTTPS, optional)',500,0,'','url')+field('message','Relevant experience and availability',1200,10,'','area'),'Submit application',id));
 case 'rfq':return openEditor('<h2>Request a supplier quote</h2>'+hubDetails(feedRows.find(r=>r.id===id)||{})+'<p>Keep proprietary specifications out of this request.</p>'+
  form('inquiry',field('quantity','Quantity and units',90,1)+field('deadline','Delivery window',90,2)+field('message','Requirements and destination',900,10,'','area'),'Send enquiry',id));
 case 'inquiry':return act('reply',id,{message:'Quantity · '+data.quantity+'\nDelivery · '+data.deadline+'\n'+data.message});
 case 'respond':return openEditor('<h2>Private response</h2><p>'+(tour?'Try a sample response. It stays in this tab.':'Only you and the author can read this. Continue the conversation in your inbox.')+'</p>'+form('reply',field('message','Message (10 characters minimum)',1200,10,'','area'),tour?'Try response':'Send privately',id));
 case 'search':filters={following:filters.following,companyId:filters.companyId,search:data.search.trim(),mine:section==='Home'?filters.mine:data.mine==='on',category:data.category||'',discipline:data.discipline||'',specialty:data.specialty||''};offset=0;break;
 case 'thread':await thread(id);return render();
 case 'older':case 'newer':case 'refreshThread':

   return thread(id,action==='older'?page+20:action==='newer'?Math.max(0,page-20):0);
 case 'message':
   await api('message',{id,message:data.message});
   drafts.delete(id);$('#editor textarea[name=message]').value='';
   offset=0;
   await Promise.all([thread(id),render()]);
   return;
 case 'quick':
   filters={};
   section=id;offset=0;person=null;
   await render();
   return act('create');
 case 'tab':filters=id==='Inbox'&&(center.dmUnread||center.direct&&!center.unread)?{direct:true}:{};section=id;offset=0;person=null;break;
 case 'person':filters={};section='Profile';offset=0;person=id;break;
 case 'next':offset+=12;break;
 case 'prev':offset=Math.max(0,offset-12);break;
 default:
   if(['remove','withdraw'].includes(action)&&!confirm(action==='remove'?'Delete this entry and all its responses?':'Withdraw this proposal and delete the conversation for both participants?'))return;
   if(action==='profile')await preparePhoto(data);
   if(action==='publish'&&data.attachment){
     if(data.attachment.size)data.illustration=await compressPost(data.attachment);
     delete data.attachment;
   }
   if(me?.cohort&&action==='publish'&&data.kind==='Portfolio'){
     await api(action,data);
     return act('passport',me.uid);
   }
   await api(action,{...data,id});
   if(action==='reply')commercialDrafts.delete(commercialKey($('#editor form')));
   if(action==='withdraw')drafts.delete(id);modal.close();offset=0;if(action==='publish'||action==='reply')filters={};if(action==='publish'){person=null;if(section==='Home')filters={latest:true};}
   if(action==='company'){filters={};return start();}
   if(action==='profile'){
     const initial=!me.profile;
     if(initial){section='Home';filters={};person=null;}
     return start();
   }
   if(action==='reply')section='Inbox';
 }
 await render();
}
let pendingPeer=null;
function visitPeer(button){
 if(!modal.open||!button.isConnected||chatLog()?.dataset.peer!==button.dataset.id)return;
 if(busy){pendingPeer=button;return}
 pendingPeer=null;
 run(async()=>{
  const previous={section,person,filters,offset}
  button.setAttribute('aria-busy','true')
  try{
   await act('person',button.dataset.id)
   if(section==='Profile'&&view.querySelector('.profile-head')){
    if(modal.open)modal.close()
    window.scrollTo({top:0,behavior:'instant'})
   }else if(modal.open)notice('This profile is unavailable.')
  }catch(error){
   if(!view.querySelector('.profile-head'))({section,person,filters,offset}=previous)
   throw error
  }finally{
   button.removeAttribute('aria-busy')
   if(modal.open)connectionLabel()
  }
 })
}
async function run(task){
 if(busy)return;
 busy=true;notice('');pendingConfirmation='';
 for(const element of document.querySelectorAll('.confirmation'))element.textContent='';
 const submitting=document.querySelector('.access-screen form button.primary:focus,button[type=submit]:focus,form button:not([type]):focus');
 if(submitting)submitting.disabled=true;
 lockConversation(true);
 try{
  await task();
  if(pendingConfirmation)showConfirmation(pendingConfirmation);
 }catch(e){notice((pendingConfirmation?pendingConfirmation+' ':'')+(e.message||'Something went wrong. Please try again.'));}finally{busy=false;lockConversation(false);if(submitting)submitting.disabled=false;restoreSection();if(pendingPeer){const peer=pendingPeer;pendingPeer=null;visitPeer(peer)}}
}
// A virtual keyboard may cover the layout viewport on mobile Safari.
const viewport=window.visualViewport;
if(viewport){
 const adjustViewport=()=>{
  const focused=document.activeElement?.matches('input,textarea');
  const covered=focused&&window.innerWidth<=700&&window.innerHeight-viewport.height>120&&viewport.scale===1;
  document.body.classList.toggle('keyboard-open',Boolean(covered));
  if(!covered)return;
  document.body.style.setProperty('--visible-height',viewport.height+'px');
  document.body.style.setProperty('--visible-top',viewport.offsetTop+'px');
  const box=document.activeElement.getBoundingClientRect();
  if(box.bottom>viewport.height+viewport.offsetTop||box.top<viewport.offsetTop+54)
   document.activeElement.scrollIntoView({block:'center'});
 };
 viewport.addEventListener('resize',adjustViewport);
 document.addEventListener('focusout',()=>requestAnimationFrame(adjustViewport));
}
modal.addEventListener?.('close',()=>{
 if(!modal.open&&modal.querySelector?.('.mfa-panel'))$('#editor').innerHTML='';
 if($('#mail-password')?.isConnected){$('#editor').innerHTML='';clearTimeout(mailTick);}
 watcher?.refresh();
});
async function togglePostLike(button){
 const row=feedRows.find(r=>r.id===button.dataset.id);
 if(!row||button.disabled)return;
 const liked=Boolean(row.liked?.length);
 const controls=button.closest('.member-like').querySelectorAll('button');
 controls.forEach(b=>b.disabled=true);
 try{
  await api(liked?'unlike':'like',{id:row.id});
  if(!button.isConnected)return;
  row.liked=liked?[]:[{reaction:'Like'}];
  row.appreciations=[{count:Math.max(0,(row.appreciations?.[0]?.count||0)+(liked?-1:1))}];
  button.classList.toggle('reacted',!liked);
  button.setAttribute('aria-pressed',String(!liked));
  button.querySelector('span').textContent='Like · '+row.appreciations[0].count;
 }catch(err){if(button.isConnected)notice(err.message)}
 finally{controls.forEach(b=>b.disabled=false)}
}
$('#dismiss').onclick=()=>modal.close();
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]')||(!e.target.closest('a,button,input,select,textarea')&&e.target.closest('.directory-card.peer')?.querySelector('button[data-action=person]'));
 if(b && b.classList.contains('chat-person'))return visitPeer(b);
 if(b?.dataset?.action==='togglePostLike')return void togglePostLike(b);
 if(b)run(()=>act(b.dataset.action,b.dataset.id,b.dataset.action==='react'?{reaction:b.textContent}:undefined));
});
document.addEventListener('input',e=>{
 const el=e.target;
 const key=commercialKey(el.form);
 if(key)commercialDrafts.set(key,new FormData(el.form));
 if(el.name==='attachment'){
   const box=$('#proof'),image=box.querySelector('img'),file=el.files[0],alt=box.querySelector('input');
   box.hidden=true;alt.required=false;alt.value='';image.removeAttribute('src');
   if(!file)return;
   compressPost(file).then(src=>{
     if(el.files[0]!==file)return;
     image.src=src;box.hidden=false;alt.required=true;
   }).catch(err=>{if(el.files[0]===file){el.value='';notice(err.message);}});
   return;
 }
 if((emailCodes||el.form?.dataset.action==='confirmMailbox')&&['username','emailCode'].includes(el.name)&&$('#mail-check')){
   if(el.name==='username'){el.closest?.('.access-screen')?.classList.remove('code-step');$('input[name=emailCode]').value='';$('input[name=emailCode]').refreshDigits?.();$('#delivery').textContent='';}
   if(el.form?.dataset.action==='confirmMailbox')renderMailWait();
  else toggleEmailFields();
 }
 if(el.form?.dataset.action==='feedReply'){
   const key=el.form.dataset.id;if(el.value)replyDrafts.set(key,el.value);else replyDrafts.delete(key);
 }
 if(el.form?.dataset.action==='dmSend'){const suggestion=$('#editor .intro-topic');if(suggestion)suggestion.hidden=!!el.value;const k='dm-'+el.form.dataset.id;if(el.value)drafts.set(k,el.value);else drafts.delete(k);}
 if(el.form?.dataset.action==='message'){
   const id=el.form.dataset.id;
   if(el.value)drafts.set(id,el.value);else drafts.delete(id);
   $('#remaining').textContent=(1200-el.value.length)+' left';
 }
 if(el.form?.dataset.action==='profile'&&$('.profile-preview')){
   if(['name','headline'].includes(el.name))$('#preview-'+el.name).textContent=el.value;
   if(el.name==='cover'&&covers.includes(el.value))$('.profile-preview').className='profile-preview cover-'+el.value;
   if(el.name==='zoom'&&$('#portrait img'))$('#portrait img').style.transform='scale('+Number(el.value)/100+')';
 }
});
document.addEventListener('change',e=>{
 if(e.target.name==='kind'&&section==='Marketplace')updateListingKind(e.target.value);
 const el=e.target;
 if(el.name==='clear'&&el.checked){
   $('input[name=image]').value='';$('.crop').hidden=true;
   $('#portrait').innerHTML=avatar(me.profile.name);
 }
 if(el.name==='image'){
   const file=el.files[0];
   $('#portrait').innerHTML=face(me.profile);$('.crop').hidden=true;
   if($('input[name=clear]'))$('input[name=clear]').checked=false;
   if(!file)return;
   if(file.size>5242880||!['image/jpeg','image/png','image/webp'].includes(file.type)){
    el.value='';return notice('Select a JPG, PNG or WebP under 5 MB.');
   }
   notice('');const reader=new FileReader();
   reader.onload=()=>{
    if(el.isConnected&&el.files[0]===file){
     const img=document.createElement('img');img.alt='Photo preview';img.className='avatar';img.src=reader.result;
     $('#portrait').replaceChildren(img);$('.crop').hidden=false;$('input[name=zoom]').value=100;
    }
   };reader.readAsDataURL(file);
 }

 if(e.target.id==='recovery-method')toggleEmailFields();

 if(e.target.name==='goal'&&$('#goal-note'))$('#goal-note').textContent=roleNotes[e.target.value]||roleNotes.Explore;
});
function showLoginWait(button,seconds){
 const until=Date.now()+seconds*1000;
 function update(){
  if(!button.isConnected)return;
  const left=Math.ceil((until-Date.now())/1000);
  if(left<=0){
   button.disabled=false;
   button.textContent='Sign in';
   if($('#access-note')?.textContent===waitMessage)notice('');
   return;
  }
  button.disabled=true;
  button.textContent='Try again in '+(left>60?Math.ceil(left/60)+' min':left+'s');
  setTimeout(update,Math.min(1000,until-Date.now()));
 }
 const waitMessage=$('#access-note')?.textContent;
 update();
}
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target;
 const values=Object.fromEntries(new FormData(f));
 if(f.dataset.parent)values.parent=f.dataset.parent;
 if(f.closest('.access-screen')){
  if(busy)return;
  // Both registration methods use the same notice. Keep credentials in the email form.
  if(f.dataset.action==='googleStart'&&f.closest('[data-screen=register]')){
   const consent=f.closest('.access-screen').querySelector('form[data-action=register] input[name=accepted]');
   if(!consent?.reportValidity()||!consent.checked)return;
   values.accepted=consent.value;
  }
  const submit=f.querySelector('button.primary'),login=f.dataset.action==='login';
  if(submit.disabled)return;
  let label=login?'Sign in':submit.textContent,wait=0;
  submit.disabled=true;submit.textContent=({googleStart:'Connecting to Google…',login:'Signing in…',register:'Creating account…',recover:'Resetting password…',profile:'Saving profile…'})[f.dataset.action]||'Please wait…';
  run(async()=>{
   try{await act(f.dataset.action,f.dataset.id,values);}
   catch(error){
    if(login&&error.status===503)label='Retry sign-in';
    if(login&&error.status===429&&Number.isInteger(error.retryAfter)&&error.retryAfter>0&&error.retryAfter<=86400)
     wait=error.retryAfter;
    throw error;
   }
  }).finally(()=>{
   if(wait)return showLoginWait(submit,wait);
   submit.disabled=false;submit.textContent=label;
  });
 }else run(()=>act(f.dataset.action,f.dataset.id,values));
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
function startupError(e){
 if(tour)throw e;
 if(e.status!==401)return accessFailure(false);
 emailCodes=e.emailCodes===true;
 const params=new URLSearchParams(location.search);
 gate(params.has('join')?'register':params.has('recover')?'recover':location.hash==='#activate'||params.has('activate')?'activate':'login');
 if(params.has('google')||params.get('verify')==='founder'){
  if(params.get('google')==='verify'||params.get('verify')==='founder'){
   history.replaceState(null,'','/app/');
   return api('mfaPending').then(r=>window.sageMfa.prompt(r.factors)).catch(err=>notice(err.message));
  }
  const messages={
   cancelled:'Google sign-in was cancelled. You can try again.',
   existing:'You already have a SAGE account with this email. Sign in with your existing password or use Forgot password.',
   denied:'This Google account cannot access SAGE.',
   retry:'Could not complete Google sign-in. Start again from this page.',
   unavailable:'Google sign-in is temporarily unavailable. Please try again later.'
  };
  const status=params.get('google');
  if(Object.hasOwn(messages,status))notice(messages[status]);
  params.delete('google');
  history.replaceState(null,'','/app/'+(params.size?'?'+params:''));
 }
 if(e.message!=='Sign in to continue.')throw e;
}
run(async()=>{try{await start();}catch(e){return startupError(e);}});

// Keep the composer above mobile keyboards that resize only the visual viewport.
if(typeof window!=='undefined'&&window.visualViewport){
 const fitChat=()=>{
  modal.style.setProperty('--chat-height',window.visualViewport.height+'px')
  modal.style.setProperty('--chat-top',window.visualViewport.offsetTop+'px')
 }
 window.visualViewport.addEventListener('resize',fitChat)
 window.visualViewport.addEventListener('scroll',fitChat)
 fitChat()
}

;(()=>{
 let last=0,delta=0
 const show=()=>{nav.classList?.remove('dock-away');delta=0}
 window.addEventListener('scroll',()=>{
  const y=Math.max(0,Math.min(window.scrollY,document.documentElement.scrollHeight-innerHeight))
  const change=y-last;last=y
  if(section==='Settings'||innerWidth>700||y<40||modal.open){show();return}
  if(Math.sign(change)!==Math.sign(delta))delta=0
  delta+=change
  if(delta>24)nav.classList.add('dock-away')
  if(delta< -7)show()
 },{passive:true})
 nav.addEventListener('focusin',show)
 nav.addEventListener('click',show)
 modal.addEventListener('click',event=>{
  if(event.target===modal&&modal.querySelector('.member-panel')&&event.clientX>modal.getBoundingClientRect().right)modal.close()
 })
})()
