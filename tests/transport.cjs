// Optional transport check. Random, disposable topic. No member identities or chat data.
const {randomUUID}=require('node:crypto');
const {connection,wake}=require(process.cwd()+'/lib/inbox.cjs');
const cfg={u:process.env.FUSEIN_SUPABASE_URL,anon:process.env.FUSEIN_PUBLISHABLE_KEY,salt:randomUUID()};
if(!cfg.u||!cfg.anon){console.log('No preview transport configuration');process.exit(0);}
const actor=randomUUID(),settings=connection(cfg,actor);
if(!settings)throw Error('Check public key type');
const ws=new WebSocket(settings.url+'?vsn=1.0.0&apikey='+encodeURIComponent(settings.key));
const limit=setTimeout(()=>{console.log('SIGNAL TIMEOUT');process.exit(1);},12000);
ws.onopen=()=>ws.send(JSON.stringify({topic:'realtime:'+settings.topic,event:'phx_join',ref:'1',payload:{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}}}));
ws.onmessage=async e=>{
 const x=JSON.parse(e.data);
 if(x.event==='phx_reply'&&x.payload.status==='ok'){
   console.log('Transport joined');
   if(!await wake(cfg,[actor]))throw Error('Broadcast unavailable');
 }
 if(x.event==='broadcast'&&x.payload.event==='refresh'){
   clearTimeout(limit);console.log('PASS live signal received');ws.close();
 }
};
