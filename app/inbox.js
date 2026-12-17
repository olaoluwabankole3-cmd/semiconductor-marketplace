'use strict';
// Broadcast is an invalidation hint only. Ignore all remote payload data.
window.watchInbox=function({read,apply,peer,failed,live}){
 let stopped=false,socket=null,joined=false,beat,timeout,retry=0,attempt=0;
 let timer,running=false,again=false,last=0;
 function disconnect(){
   clearTimeout(timeout);clearInterval(beat);
   const old=socket;socket=null;joined=false;
   if(old){old.onclose=old.onmessage=old.onopen=null;old.close();}
   if(!stopped)live(false);
 }
 function queue(delay=150){
   if(running){again=true;return;}
   if(stopped||document.hidden)return;
   clearTimeout(timer);timer=setTimeout(sync,delay);
 }
 function connect({url,key,topic}){
   const channel='realtime:'+topic;
   const client=socket=new WebSocket(url+'?vsn=1.0.0&apikey='+encodeURIComponent(key));
   let ref=0,waiting=false;
   const send=(topic,event,payload)=>client.send(JSON.stringify({topic,event,payload,ref:String(++ref)}));
   timeout=setTimeout(()=>client.close(),10000);
   client.onopen=()=>send(channel,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}});
   client.onmessage=e=>{
     let msg;try{msg=JSON.parse(e.data);}catch{return;}
     if(msg?.topic==='phoenix'&&msg.event==='phx_reply'){waiting=false;return;}
     if(msg?.topic!==channel)return;
     if(msg.event==='phx_reply'&&msg.ref==='1'){
       if(msg.payload?.status!=='ok'){client.close();return;}
       clearTimeout(timeout);joined=true;attempt=0;live(true);queue();
       beat=setInterval(()=>{
         if(waiting||client.readyState!==1){client.close();return;}
         waiting=true;send('phoenix','heartbeat',{});
       },24000);
     }else if(msg.event==='broadcast'&&msg.payload?.event==='refresh'&&joined)queue();
     else if(['phx_error','phx_close'].includes(msg.event))client.close();
   };
   client.onclose=()=>{
     disconnect();retry=Date.now()+Math.min(90000,3000*2**Math.min(5,attempt++));queue(1000);
   };
 }
 async function sync(){
   if(stopped||document.hidden)return;
   if(running){again=true;return;}
   if(Date.now()-last<850){queue(900);return;}
   last=Date.now();running=true;
   try{
     const who=peer(),want=!socket&&last>=retry;
     const info=await read({peer:who,connect:want});
     if(stopped||document.hidden)return;
     if(want&&info.connection&&!socket)connect(info.connection);
     if(who===peer())again=Boolean(await apply(info,who,joined))||again;
     else again=true;
   }catch(error){if(!stopped)failed(error);}
   finally{
     running=false;
     queue(again?950:joined?(peer()?25000:60000):(peer()?5500:18000));again=false;
   }
 }
 function visibility(){
   if(document.hidden){clearTimeout(timer);disconnect();}
   else{retry=0;queue(0);}
 }
 const refresh=()=>queue();
 document.addEventListener('visibilitychange',visibility);
 window.addEventListener('online',visibility);
 window.addEventListener('focus',refresh);
 queue(0);
 return {refresh,stop(){
   stopped=true;clearTimeout(timer);disconnect();
   document.removeEventListener('visibilitychange',visibility);
   window.removeEventListener('online',visibility);window.removeEventListener('focus',refresh);
 }};
};
