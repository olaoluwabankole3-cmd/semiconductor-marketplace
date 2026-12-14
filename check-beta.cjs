// Fail closed if a deployment has lost its database connection. No writes.
if(process.env.VERCEL_ENV==='production'||process.env.VERCEL_GIT_COMMIT_REF==='fusein-product'){
 const c=require('./lib/intake-server.cjs');
 const cfg=c.config();
 if(!cfg)throw Error('Member configuration missing');
 c.request(cfg,'/rest/v1/rpc/fusein_gateway_ok',{method:'POST',data:{}})
 .then(r=>{
   if(!r.ok||r.data!==true)throw Error();
   return c.request(cfg,'/rest/v1/rpc/activation_allowed',{method:'POST',data:{address:'deployment-check@example.invalid'}});
 }).then(r=>{
   if(!r.ok||r.data!==false)throw Error();
   console.log('FuseIn database connection verified');
 }).catch(()=>{console.error('Database connection unavailable');process.exitCode=1;});
}
if(process.env.VERCEL_ENV==='preview'){
 process.env.RUN_DISPOSABLE_BETA_TEST='yes';
 require('./tests/hosted-beta.cjs');
}
