// One preview build only. Use a generated identity. No credentials or profile details in logs.
if(process.env.RUN_DISPOSABLE_BETA_TEST==='yes'&&process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='fusein-product'){
 const member=require('../api/member');
 const {randomBytes}=require('node:crypto');
 const username='qa677a1f92eda1d2cdb19c';
 let cookie='';
 async function check(action,data={},expected=200){
  const headers={origin:'https://test.invalid',host:'test.invalid','content-type':'application/json','x-vercel-forwarded-for':'192.0.2.81',cookie};
  const res={setHeader(name,v){if(name==='Set-Cookie')cookie=v.split(';')[0]},status(n){this.code=n;return this},json(x){this.body=x}};
  await member({method:'POST',headers,body:{action,...data}},res);
  if(res.code!==expected)throw Error(action+' returned '+res.code);
  return res.body;
 }
 (async()=>{
  const password=randomBytes(24).toString('hex');
  const {recovery,signedIn}=await check('register',{username,password,accepted:true});
  if(!signedIn||!recovery)throw Error('grant unavailable');
  const state=await check('state');
  if(state.admin)throw Error('Unexpected founder access');
  await check('profile',{name:'Temporary QA',goal:'Learn',headline:'Interface test',skills:'RTL',bio:''});
  for(const view of ['Home','Inbox','Network','Companies','Marketplace','Saved'])await check('browse',{view});
  await check('browse',{view:'Home',following:true});await check('person',{id:state.uid});
  await check('requests');
  const next=randomBytes(24).toString('hex');
  const reset=await check('recover',{username,password:next,code:recovery});
  if(!reset.signedIn||!reset.recovery)throw Error('Reset failed');
  await check('logout');await check('login',{email:username,password:next});await check('logout');
  console.log('FuseIn beta smoke passed');
 })().catch(e=>{console.error('Beta check failed',e.message);process.exitCode=1});
}
