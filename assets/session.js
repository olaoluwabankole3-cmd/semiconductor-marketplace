'use strict';
// Tabs share the HttpOnly session cookie. Only a change signal crosses tabs.
window.sageSession=(()=>{
 let channel;
 const key='sage-session-change';
 const refresh=()=>{
  document.documentElement.hidden=true;
  location.reload();
 };
 try{
  channel=new BroadcastChannel(key);
  channel.onmessage=refresh;
 }catch{}
 window.addEventListener('storage',event=>{if(event.key===key&&event.newValue)refresh();});
 return ()=>{
  if(channel)channel.postMessage('changed');
  else try{localStorage.setItem(key,String(Date.now()));localStorage.removeItem(key);}catch{}
 };
})();
