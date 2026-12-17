const test=require('node:test'),assert=require('node:assert/strict');
const {terms,filter,compare}=require('../lib/market.cjs');
const entryId='00000000-0000-0000-0000-000000000001';
test('marketplace keeps price optional, bounds terms and isolates IP licenses',()=>{
 const brief={kind:'Request',market_area:'Verification',price_unit:'NGN',guide_price:'22500.50',lead_days:'7',license_terms:'Evaluation'};
 const result=terms(brief);
 assert.equal(result.guide_price,22500.5);assert.equal(result.license_terms,'');
 assert.equal(terms({...brief,kind:'IP'}).license_terms,'Evaluation');
 assert.equal(terms({...brief,guide_price:''}).price_unit,null);
 for(const invalid of [{guide_price:'1.001'},{guide_price:'-1'},{price_unit:'invalid'},{lead_days:'1096'},{lead_days:'0'},{market_area:'unknown'},{deliverables:'a'.repeat(601)}])
  assert.throws(()=>terms({...brief,...invalid}));
 assert.deepEqual(terms({...brief,kind:'Post'}),{});
});
test('supplier filters include IP and services, sorting by currency before value',()=>{
 const params=new URLSearchParams();
 filter(params,{category:'Suppliers',sort:'price',firms:true,market_area:'FPGA',unit:'USD'});
 assert.equal(params.get('kind'),'in.(Service,IP)');
 assert.equal(params.get('company'),'not.is.null');
 assert.equal(params.get('price_unit'),'eq.USD');
 assert.equal(params.get('market_area'),'eq.FPGA');
 assert.match(params.get('order'),/^price_unit.asc.nullslast,guide_price.asc/);
 assert.throws(()=>filter(params,{category:'Post'}));
});
test('only the buyer may query proposals, paginated and shortlisted',async()=>{
 let calls=0;
 await assert.rejects(compare(async url=>{calls++;assert.match(url,/owner=eq.buyer/);return [{owner:'other'}]},{entryId},'buyer',0),{status:403});
 assert.equal(calls,1);
 const out=await compare(async url=>{
  if(url.startsWith('entries?'))return [{owner:'buyer'}];
  const q=new URLSearchParams(url.split('?')[1]);
  assert.equal(q.get('stage'),'eq.Shortlisted');assert.equal(q.get('entry'),'eq.'+entryId);
  assert.equal(q.get('offset'),'12');assert.equal(q.get('order'),'currency.asc,amount.asc,id.asc');
  return Array(13).fill({});
 },{entryId,shortlist:true,sort:'price'},'buyer',12);
 assert.equal(out.more,true);assert.equal(out.rows.length,12);
});
test('tour buyer can compare, shortlist, award and track a delivery',async()=>{
 const window={};require('node:vm').runInNewContext(require('node:fs').readFileSync('tour/sample.js','utf8'),{window});
 const api=window.sampleWorkspace,browse=opts=>api('browse',{view:'Inbox',offset:0,...opts});
 const compare={compare:true,entryId:'mine'};
 await assert.rejects(browse({...compare,entryId:'brief'}));
 assert.equal((await browse({...compare,sort:'days'})).rows[0].id,'competing');
 assert.equal((await browse({...compare,sort:'price'})).rows[0].id,'incoming');
 await api('stage',{id:'incoming',stage:'Shortlisted'});
 assert.equal((await browse({...compare,shortlist:true})).rows.length,1);
 await api('project',{id:'incoming',expected:0,operation:'select'});
 assert.equal((await browse(compare)).rows.find(r=>r.id==='competing').stage,'Declined');
 assert.ok((await browse({projects:true,turn:'delivery'})).rows[0].selected_at);
 await api('simulateDelivery',{id:'incoming'});
 assert.equal((await browse({projects:true,turn:'review'})).rows.length,1);
 assert.equal((await browse({projects:true,turn:'delivery'})).rows.length,0);
});
