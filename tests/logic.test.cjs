const test=require('node:test'),assert=require('node:assert/strict');
const {simulate,inspect,record}=require('../app/logic.js');
const examples={
 alarm:[['NOT','B'],['AND','A','G1']],
 mux:[['NOT','S'],['AND','A','G1'],['AND','B','S'],['OR','G2','G3']],
 carry:[['AND','A','B'],['AND','B','C'],['AND','A','C'],['OR','G1','G2'],['OR','G4','G3']]
};
for(const [key,gates] of Object.entries(examples))test('complete logic table and replay for '+key,()=>{
 const item=record(key,gates),test=inspect(item);
 assert.equal(test.ok,true);
 for(const {input,out} of test.rows){
  const [a,b,c]=[...input].map(Number);
  assert.equal(out,key==='alarm'?a*(1-b):key==='mux'?(c?b:a):Number(a+b+c>=2));
 }
 for(const change of [{closed:true},{review_hold:true},{title:'Fake'},{kind:'Post'},{snippet:item.snippet+'\nXOR A B'}])assert.equal(inspect({...item,...change}),null);
});
test('reject invalid gates, cycles, missing pins and oversized designs',()=>{
 for(const gates of [null,[],[null],[['AND','A','B']],[['NOT','G1']],[['toString','A','B']],[['OR','B','C']],[['NOT','A','B']],Array(20).fill(['NOT','A'])])assert.equal(record('alarm',gates),null);
 assert.equal(simulate('other',[]),null);
});
