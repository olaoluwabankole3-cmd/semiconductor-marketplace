const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const c=require('../lib/intake-server.cjs'),founder=require('../api/founder');
test('beta metrics require a founder session and are never cached',async t=>{
 let allowed=false,calls=0;
 t.mock.method(c,'config',()=>({}));
 t.mock.method(c,'founder',async()=>allowed);
 t.mock.method(c,'request',async(_,path,opts)=>{
  assert.equal(path,'/rest/v1/rpc/sage_beta_metrics');assert.deepEqual(opts.data,{});
  calls++;return {ok:true,data:{registered:2}};
 });
 const req={method:'POST',headers:{host:'test.invalid',origin:'https://test.invalid','content-type':'application/json'},body:{action:'betaMetrics',admin:true}};
 const res={setHeader(k,v){this[k]=v},status(n){this.code=n;return this},json(b){this.data=b}};
 await founder(req,res);assert.equal(res.code,401);assert.equal(calls,0);
 allowed=true;await founder(req,res);assert.equal(res.code,200);assert.equal(calls,1);
 assert.equal(res['Cache-Control'],'no-store');assert.equal(res.data.registered,2);
});
test('empty beta has no implied conversion or retention rate',()=>{
 const js=require('node:fs').readFileSync('assets/founder.js','utf8');
 const cards=vm.runInNewContext(js.slice(js.indexOf('function betaCards'),js.indexOf('async function loadBeta'))+';betaCards');
 const rows=cards({registered:0,profiles:0,active:0,returning:0});
 assert.match(rows[1][2],/^—/);assert.match(rows[3][2],/^—/);
});
