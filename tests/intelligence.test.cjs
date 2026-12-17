const test=require('node:test'),assert=require('node:assert/strict');
const {matches,suggest,evidence}=require('../app/pathways.js');
const {handle}=require('../lib/intelligence.cjs');
const c=require('../lib/intake-server.cjs');
const state={focus:'',evidence:[],progress:{solved:[{key:'alarm'}]}};
test('role terms have word boundaries and never echo unknown input',()=>{
 assert.deepEqual(matches('statistics and advance'),[]);
 assert.deepEqual(matches('SystemVerilog, UVM, UVM, RTL and FPGA').map(x=>x.name),['RTL design','Verification','FPGA']);
 assert.equal(matches('Place-and-route')[0].name,'Physical design');
 assert.doesNotMatch(JSON.stringify(matches('<script>FPGA</script>')),/script/);
});
test('focus takes precedence, practice avoids repeated circuits and completed resources',()=>{
 const profile={skills:'FPGA'},data={...state,evidence:[{skill:'Packaging',peers:2}]};
 assert.equal(suggest(profile,data).name,'Packaging');
 const next=suggest(profile,{...data,focus:'Verification'},{cocotb:'Done'});
 assert.equal(next.next,'mux');assert.equal(next.resource,'hdl');
 assert.equal(suggest(profile,state,{nand:'In progress'}).resource,'nand');
 assert.equal(suggest(profile,{...state,focus:'Analog design'}).next,null);
});
test('profile, endorsement and simulation signals stay separate',()=>{
 const signals=evidence({skills:'SystemVerilog'},state);
 assert.equal(signals.find(x=>x.name==='RTL design').solved,0);
 assert.equal(signals.find(x=>x.name==='RTL design').listed,true);
 assert.equal(signals.find(x=>x.name==='Digital logic').solved,1);
 assert.ok(signals.every(x=>!x.peers));
});
test('preference writes pass only allowed attributes and never forward identity or pasted text',async()=>{
 const calls=[],uid='00000000-0000-4000-8000-000000000001';
 const check=b=>handle(b,async(...args)=>{calls.push(args);return true;},uid,c,()=>200,n=>n);
 for(const b of [{op:'hide',id:uid,category:'person'},{op:'focus',focus:'foo'},{op:'hide',id:[],category:'listing'},{op:'role'}])assert.equal(await check(b),400);
 assert.equal(calls.length,0);
 assert.equal(await check({op:'focus',focus:'FPGA',description:'PRIVATE',id:uid}),200);
 assert.deepEqual(calls[0],['rpc/sage_focus','POST',{op:'focus',topic:'FPGA',ref:null}]);
});
