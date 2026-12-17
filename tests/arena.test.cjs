const test=require('node:test'),assert=require('node:assert/strict');
const logic=require('../app/logic.js'),{score,progress}=require('../lib/arena.cjs');
const circuits={
 sum:[['XOR','A','B'],['XOR','G1','C']],
 equal:[['XOR','A','C'],['XOR','B','D'],['OR','G1','G2'],['NOT','G3']],
 carry:[['AND','A','B'],['AND','B','C'],['AND','A','C'],['OR','G1','G2'],['OR','G3','G4']],
 alarm:[['NOT','B'],['AND','A','G1']],
 mux:[['NOT','S'],['AND','A','G1'],['AND','B','S'],['OR','G2','G3']]
};
const fixture=(key,member,paired=null)=>({...logic.record(key,circuits[key]),id:member,member,slot:member,paired});
test('full adder outputs and comparator match arithmetic on every input',()=>{
 const sum=logic.simulate('sum',circuits.sum),carry=logic.simulate('carry',circuits.carry);
 sum.rows.forEach((r,i)=>assert.equal(r.out+2*carry.rows[i].out,[...r.input].reduce((n,x)=>n+Number(x),0)));
 for(const r of logic.simulate('equal',circuits.equal).rows)assert.equal(r.out,Number(r.input.slice(0,2)===r.input.slice(2)));
});
test('reputation counts distinct passing missions only',()=>{
 const rows=Object.keys(circuits).map(k=>fixture(k,k));
 assert.equal(progress(rows).level,'III');
 assert.equal(progress(rows.slice(0,3)).level,'II');
 assert.equal(progress([rows[0],rows[0],{...rows[1],closed:true}]).solved.length,1);
 assert.equal(progress([{...rows[0],snippet:'forged'}]).level,'Unranked');
});
test('relay combines two valid complementary circuits, excluding incomplete teams',()=>{
 const pair=[fixture('sum','first'),fixture('carry','second','first')];
 const state=score([...pair,fixture('sum','third')],'relay','sum','first');
 assert.equal(state.ranked[0].gates,7);assert.equal(state.open.length,1);
 assert.equal(score([pair[0],{...pair[1],snippet:'forged'}],'relay','sum','first').total,0);
});
test('ties share places, forged gate counts and unrelated solutions are ignored',()=>{
 const slow=fixture('sum','slow');
 slow.snippet+='\nOR G2 G2';slow.gates=1;
 const result=score([slow,fixture('sum','b'),fixture('sum','a'),fixture('alarm','c')],'sum','sum','slow');
 assert.deepEqual(result.ranked.map(x=>x.rank),[1,1,3]);assert.equal(result.ranked[2].gates,3);
});
