const test=require('node:test'),assert=require('node:assert/strict');
const {references,alternatives,diagram,topology}=require('../app/topology.js');
const {simulate,record,missions}=require('../app/logic.js');
const {browse}=require('../lib/explorer.cjs');
for(const m of missions)test('all reference paths, states and equivalent implementations · '+m.key,()=>{
 const a=simulate(m.key,references[m.key]),b=simulate(m.key,alternatives[m.key]);
 assert.ok(a.ok&&b.ok);
 for(const x of [a,b])for(const [i,row] of x.rows.entries()){
  const svg=diagram(x,i,'');
  assert.equal(row.out,Number(m.target[i]));
  assert.equal(svg.match(/data-gate=/g).length,x.gates.length);
  assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
  assert.ok(topology(x).depth<=x.gates.length);
 }
});
test('each full adder pairing agrees with arithmetic for every input',()=>{
 for(const a of [references,alternatives])for(const b of [references,alternatives]){
  const sum=simulate('sum',a.sum),carry=simulate('carry',b.carry);
  sum.rows.forEach((r,i)=>assert.equal(r.out+2*carry.rows[i].out,[...r.input].reduce((n,x)=>n+Number(x),0)));
 }
});
test('trace identifies only ancestors and depth excludes unused gates',()=>{
 const mux=topology(simulate('mux',references.mux),'G2');
 assert.deepEqual([...mux.path].sort(),['A','G1','G2','S']);
 assert.equal(mux.depth,3);
 const sum=simulate('sum',[['AND','A','B'],['AND','G1','B'],['OR','G2','A'],['XOR','A','B'],['XOR','C','G4']]);
 assert.equal(topology(sum).depth,2);
});
test('member explorer only exposes valid active designs and bounds page size',async()=>{
 const row=record('sum',references.sum);
 const db=async path=>{
  assert.match(path,/review_hold=eq.false/);assert.match(path,/closed=eq.false/);
  return [row,{...row,closed:true},{...row,review_hold:true},{...row,snippet:'fake'},...Array(9).fill(row)];
 };
 const result=await browse({key:'sum'},db,x=>x,assert.fail);
 assert.equal(result.items.length,9);assert.ok(result.more);
 for(const b of [{key:'*'},{skip:-1},{skip:0.3}])assert.equal(await browse(b,assert.fail,assert.fail,n=>n),400);
});
