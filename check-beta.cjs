// This deployment branch may only build with the isolated Pulse staging backend.
if(process.env.VERCEL_ENV!=='preview'||process.env.SAGE_PULSE_BACKEND!=='supabase'||
 process.env.FUSEIN_SUPABASE_URL!=='https://ftebgucyoplxavcduxbc.supabase.co'||
 !require('./lib/intake-server.cjs').config()){
 throw Error('SAGE-Staging preview environment is required');
}

// Fail closed if a deployment has lost its database connection. No writes.
if(process.env.VERCEL_ENV==='production'||process.env.VERCEL_GIT_COMMIT_REF==='fusein-product'||
 process.env.SAGE_PULSE_BACKEND==='supabase'){
 const c=require('./lib/intake-server.cjs');
 const cfg=c.config();
 if(!cfg)throw Error('Member configuration missing');
 c.request(cfg,'/rest/v1/rpc/fusein_gateway_ok',{method:'POST',data:{}})
 .then(r=>{
   if(!r.ok||r.data!==true)throw Error();
   return c.request(cfg,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address:'deployment-check@example.invalid'}});
 }).then(r=>{
   if(!r.ok||r.data!==false)throw Error();
   console.log('SAGE database connection verified');
 }).catch(()=>{console.error('Database connection unavailable');process.exitCode=1;});
}

// Test delivery on a disposable address. Use no member sessions or stored messages.
if(process.env.VERCEL_ENV==='production'){
 const {randomUUID}=require('node:crypto');
 const {connection,wake}=require('./lib/inbox.cjs');
 const cfg={...require('./lib/intake-server.cjs').config(),salt:randomUUID()};
 const actor=randomUUID(),settings=connection(cfg,actor);
 if(!settings)throw Error('Expected a publishable realtime key');
 const ws=new WebSocket(settings.url+'?vsn=1.0.0&apikey='+encodeURIComponent(settings.key));
 const limit=setTimeout(()=>{console.error('Inbox signal not received');ws.close();process.exitCode=1;},12000);
 const topic='realtime:'+settings.topic;
 ws.onopen=()=>ws.send(JSON.stringify({topic,event:'phx_join',ref:'1',payload:{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}}}));
 ws.onmessage=async event=>{
   const packet=JSON.parse(event.data);
   if(packet.topic!==topic)return;
   if(packet.event==='phx_reply'&&packet.payload.status==='ok'){
     console.log('Transport joined');
     if(!await wake(cfg,[actor]))console.error('Inbox signal unavailable');
   }
   if(packet.event==='broadcast'&&packet.payload.event==='refresh'){
     clearTimeout(limit);console.log('PASS live signal received');ws.close();
   }
 };
}
