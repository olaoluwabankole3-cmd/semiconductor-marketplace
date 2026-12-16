const test=require('node:test'),assert=require('node:assert/strict');
const member=require('../api/member');
test('private quote, company review, course and applicant API validation',async t=>{
 Object.assign(process.env,{FUSEIN_SUPABASE_URL:'https://demo.supabase.co',FUSEIN_PUBLISHABLE_KEY:'example',FUSEIN_RATE_SECRET:'a'.repeat(40)});
 const uid='00000000-0000-4000-8000-000000000001';
 const token='header.'+Buffer.from(JSON.stringify({sub:uid})).toString('base64url')+'.signature';
 let last,kind='Request',accepted=false;const id='00000000-0000-4000-8000-000000000002';
 t.mock.method(global,'fetch',async(url,init)=>{
  if(url.endsWith('/member_access'))return Response.json(!JSON.parse(init.body).admin_only);
  last={url,body:init.body&&JSON.parse(init.body),method:init.method};
  if(url.includes('entries?select=kind'))return Response.json([{kind,owner:id,closed:false}]);return Response.json(accepted);
 });
 async function call(body,expected=200,cookie='__Host-fusein='+token){
  const req={method:'POST',headers:{cookie,host:'demo.test',origin:'https://demo.test','content-type':'application/json'},body};
  const res={setHeader(){},status(n){this.code=n;return this},json(b){this.data=b}};
  await member(req,res);assert.equal(res.code,expected);return res.data;
 }
 const bid={action:'reply',id,message:'Test proposal details',plan:'Plan review\nDeliver final report',amount:'100.25',currency:'USD',days:'7'};
 for(const invalid of [{amount:'0'},{amount:'0.001'},{currency:'ZZZ'},{days:'0'},{plan:'a'},{plan:'test\n'.repeat(7)}])await call({...bid,...invalid},400);
 await call({...bid,sender:id,chosen:true});
 assert.deepEqual(last.body,{entry:id,message:bid.message,plan:['Plan review','Deliver final report'],amount:100.25,currency:'USD',days:7});
 await call({action:'reviewCompany',id,revision:id,approve:true},403);
 await call({action:'project',id,operation:'select',expected:0},409);
 accepted=true;
 await call({action:'project',id,operation:'approve',expected:1,note:'Looks good',actor:id});
 assert.deepEqual(last.body,{bid:id,operation:'approve',expected:1,note:'Looks good'});
 await call({action:'lesson',id,step:10},400);
 const course={action:'publish',kind:'Academy',title:'Test course',details:'Test course introduction',link:''};
 await call({...course,lessons:'short'},400);
 await call({...course,lessons:'Lesson one\nExample text\n---\nLesson two\nSecond example'});
 assert.equal(last.body.lessons.length,2);
 kind='Careers';
 await call({...bid,portfolio_url:'http://example.com'},400);
 await call({...bid,portfolio_url:'https://example.com'});
 assert.deepEqual(last.body,{entry:id,message:bid.message,portfolio_url:'https://example.com'});
});
