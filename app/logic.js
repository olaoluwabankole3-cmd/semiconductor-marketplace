'use strict';
// A bounded, feed-forward circuit. No submitted code is ever executed.
(function(){
 const missions=[
  {key:'alarm',title:'Sensor alarm',pins:'AB',limit:2,brief:'Sound the alarm when sensor A is high and mute B is low.',hint:'Invert the mute signal first. Combine it with the sensor.',target:'0010'},
  {key:'mux',title:'Two-way selector',pins:'ABS',limit:4,brief:'Route A to the output when S is 0. Route B when S is 1.',hint:'Make one path for each input. Enable opposite paths with S and its inverse, then merge them.',target:'00011011'},
  {key:'carry',title:'Carry detector',pins:'ABC',limit:5,brief:'Set the carry bit when at least two of A, B and C are high.',hint:'Test the three possible pairs. Any matching pair should set the output.',target:'00010111'},
  {key:'sum',title:'Sum bit',pins:'ABC',limit:5,brief:'Build the sum output of a full adder. Set Y when exactly one or three inputs are high.',hint:'XOR checks whether two bits differ. Apply it again to include the third bit.',target:'01101001'},
  {key:'equal',title:'Two-bit comparator',pins:'ABCD',limit:6,brief:'Set Y when the two-bit numbers AB and CD are equal.',hint:'Look for a difference in either bit position. Invert that result.',target:'1000010000100001'}
 ];
 const ops={AND:(a,b)=>a&b,OR:(a,b)=>a|b,XOR:(a,b)=>a^b,NOT:a=>1-a,NAND:(a,b)=>1-(a&b)};
 function simulate(key,gates){
  const m=missions.find(x=>x.key===key);
  if(!m||!Array.isArray(gates)||gates.length>m.limit)return null;
  const wires=[...m.pins];
  for(const g of gates){
   if(!Array.isArray(g)||typeof g[0]!=='string'||!Object.hasOwn(ops,g[0])||g.length!==(g[0]==='NOT'?2:3)||!g.slice(1).every(x=>wires.includes(x)))return null;
   wires.push('G'+(wires.length-m.pins.length+1));
  }
  const rows=[...m.target].map((bit,i)=>{
   const input=i.toString(2).padStart(m.pins.length,'0');
   const values=Object.fromEntries([...m.pins].map((k,j)=>[k,Number(input[j])]));
   gates.forEach(([op,a,b],j)=>{values['G'+(j+1)]=ops[op](values[a],values[b]);});
   const out=gates.length?values[wires.at(-1)]:null;
   return {input,values,out,expected:Number(bit),pass:out===Number(bit)};
  });
  return {m,gates,wires,rows,passed:rows.filter(x=>x.pass).length,ok:rows.every(x=>x.pass)};
 }
 function record(key,gates){
  const test=simulate(key,gates);
  if(!test?.ok)return null;
  const {m,passed}=test;
  return {kind:'Portfolio',title:'Chip DNA · '+m.title,contribution:'Digital logic design',tooling:'SAGE Missions, Boolean logic',
   outcome:passed+'/'+passed+' input combinations passed in logic simulation.',
   snippet:['SAGE/1 '+key,...gates.map(g=>g.join(' '))].join('\n')};
 }
 function inspect(row){
  if(row?.kind!=='Portfolio'||row.closed||row.review_hold||!row.snippet?.startsWith('SAGE/1 ')||row.snippet.length>160)return null;
  const [header,...lines]=row.snippet.split('\n'),key=header.slice(7),gates=lines.map(x=>x.split(' '));
  const canonical=record(key,gates);
  return canonical&&canonical.snippet===row.snippet&&canonical.title===row.title?simulate(key,gates):null;
 }
 function identity(row){
  const short=v=>String(v||'').slice(0,8).toUpperCase();
  const date=Date.parse(row.created_at);
  return [row.id&&'ID '+short(row.id),row.version&&'Rev '+short(row.version),
   Number.isFinite(date)&&new Date(date).toISOString().slice(0,10)].filter(Boolean).join(' · ');
 }
 function compare(a,b){
  if(!a||!b||a.m.key!==b.m.key||a.rows.length!==b.rows.length)return null;
  const matches=a.rows.map((r,i)=>r.input===b.rows[i].input&&r.out===b.rows[i].out);
  return {passed:matches.filter(Boolean).length,firstMismatch:matches.indexOf(false)};
 }
 function gateDelta(a,b){
  const difference=Math.abs(a.gates.length-b.gates.length);
  return difference?difference+' gate difference':'Same gate count';
 }
 // Step plot of simulated outputs in binary input order. No time scale.
 function signature(test){
  if(!test?.ok)return '';
  const step=128/test.rows.length;
  const line=test.rows.map(({out},i)=>(i?'V':'M0 ')+(out?5:25)+'H'+step*(i+1)).join('');
  return '<svg class="logic-signature" viewBox="0 0 128 30" role="img" aria-label="Outputs in binary input order: '+test.rows.map(r=>r.out).join('')+'"><path stroke="currentColor" opacity=".22" stroke-dasharray="2 3" d="M0 5H128M0 25H128"/><path stroke="currentColor" fill="none" stroke-width="2.25" d="'+line+'"/></svg>';
 }
 const logic={signature,identity,compare,gateDelta,missions,ops:Object.keys(ops),simulate,record,inspect};
 if(typeof module!=='undefined')module.exports=logic;
 else window.SageLogic=logic;
})();
