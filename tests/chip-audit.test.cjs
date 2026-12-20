const {strict:assert}=require('node:assert');
const {test}=require('node:test');
const L=require('../app/logic.js'),T=require('../app/topology.js');
const spec={
 alarm:(a,b)=>Number(a&&!b),
 mux:(a,b,s)=>s?b:a,
 carry:(a,b,c)=>Number(a+b+c>=2),
 sum:(a,b,c)=>(a+b+c)%2,
 equal:(a,b,c,d)=>Number(2*a+b===2*c+d)
};
for(const [family,designs] of Object.entries({reference:T.references,alternate:T.alternatives})){
 for(const [key,fn] of Object.entries(spec))test(family+' '+key+' exhaustive independent vectors',()=>{
  const gates=designs[key],sim=L.simulate(key,gates);
  assert.equal(sim.rows.length,2**fn.length);
  sim.rows.forEach((r,i)=>{
   assert.equal(r.input,i.toString(2).padStart(fn.length,'0'));
   const expected=fn(...Array.from(r.input,Number));
   assert.equal(r.out,expected);assert.equal(r.expected,expected);
  });
  assert.deepEqual(L.inspect(L.record(key,gates)).rows,sim.rows);
 });
}
for(const a of [T.references,T.alternatives])for(const b of [T.references,T.alternatives]){
 test('full adder '+(a===T.references?'ref':'alt')+' sum and '+(b===T.references?'ref':'alt')+' carry',()=>{
 const sums=L.simulate('sum',a.sum),carries=L.simulate('carry',b.carry);
 sums.rows.forEach((r,i)=>assert.equal(r.out+2*carries.rows[i].out,Array.from(r.input,Number).reduce((x,y)=>x+y)));
 });
}
test('comparison checks every input and reports the first mismatch',()=>{
 const one=L.simulate('alarm',T.references.alarm),two=L.simulate('alarm',T.alternatives.alarm);
 assert.deepEqual(L.compare(one,two),{passed:4,firstMismatch:-1});
 two.rows[2].out=0;assert.deepEqual(L.compare(one,two),{passed:3,firstMismatch:2});
 two.rows[0].input='11';assert.equal(L.compare(one,two).firstMismatch,0);
 assert.equal(L.compare(one,L.simulate('sum',T.references.sum)),null);
});
test('project identity separates same-title designs and revisions',()=>{
 const a={id:'aaaaaaaa-0000',version:'bbbbbbbb-1111',created_at:'2026-12-19T00:00:00Z'};
 assert.equal(L.identity(a),'ID AAAAAAAA · Rev BBBBBBBB · 2026-12-19');
 assert.notEqual(L.identity(a),L.identity({...a,id:'cccccccc-0000'}));
 assert.notEqual(L.identity(a),L.identity({...a,version:'dddddddd-1111'}));
});
test('comparison gives a readable gate difference including ties',()=>{
 for(const k of ['sum','equal']){
 const a=L.simulate(k,T.references[k]),b=L.simulate(k,T.alternatives[k]);
 assert.equal(L.gateDelta(a,b),k==='sum'?'Same gate count':'1 gate difference');
 }
});
test('design traces are derived from simulator output, including both implementations',()=>{
 for(const source of [T.references,T.alternatives])for(const key of Object.keys(source)){
  const t=L.simulate(key,source[key]),svg=L.signature(t);
  assert.ok(svg.includes(t.rows.map(r=>r.out).join('')));
  assert.equal((svg.match(/H/g)||[]).length,t.rows.length+2);
 }
 assert.equal(L.signature(L.simulate('alarm',[])),'');
});
