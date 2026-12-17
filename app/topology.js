'use strict';
(function(){
 const references={
  alarm:[['NOT','B'],['AND','A','G1']],
  mux:[['NOT','S'],['AND','A','G1'],['AND','B','S'],['OR','G2','G3']],
  carry:[['AND','A','B'],['XOR','A','B'],['AND','G2','C'],['OR','G1','G3']],
  sum:[['XOR','A','B'],['XOR','G1','C']],
  equal:[['XOR','A','C'],['XOR','B','D'],['OR','G1','G2'],['NOT','G3']]
 };
 function topology(test,selected){
  const depths={},uses={},dependencies={},counts={};
  for(const wire of test.wires){depths[wire]=0;uses[wire]=[];}
  test.gates.forEach(([op,...args],i)=>{
   const key='G'+(i+1);
   counts[op]=(counts[op]||0)+1;
   dependencies[key]=args;
   depths[key]=1+Math.max(...args.map(a=>depths[a]));
   for(const a of new Set(args))uses[a].push(key);
  });
  const output=test.wires.at(-1),path=new Set();
  function visit(key){
   if(path.has(key))return;
   path.add(key);
   for(const a of dependencies[key]||[])visit(a);
  }
  visit(selected||output);
  return {uses,counts,path,depth:depths[output],output};
 }
 // Each input and intermediate signal has a separate vertical bus.
 // Crossings without dots are unconnected. The last gate drives Y.
 function diagram(test,index,selected){
  const {path,output}=topology(test,selected),values=test.rows[index].values;
  const pins=test.m.pins,base=63,step=68,height=base+step*test.gates.length;
  const lane=w=>16+test.wires.indexOf(w)*15;
  const y=i=>base+step*i;
  const flag=w=>(values[w]?'high':'low')+(selected&&!path.has(w)?' dim':'');
  const trace=(w,d)=>'<path class="'+flag(w)+'" d="'+d+'"/>';
  const dot=(w,x,v)=>'<circle class="'+flag(w)+'" cx="'+x+'" cy="'+v+'" r="3"/>';
  let rails='',gates='',links='';
  test.wires.forEach((wire,i)=>{
   const x=lane(wire),pin=i<pins.length;
   const start=pin?29:y(i-pins.length)+40;
   let end=start;
   test.gates.forEach(([, ...args],j)=>args.forEach((a,k)=>{
    if(a!==wire)return;
    const yy=y(j)+(args.length===1?0:k?9:-9);
    end=Math.max(end,yy);
    links+=trace(wire,'M'+x+' '+yy+'H172')+dot(wire,x,yy);
   }));
   if(end>start)rails+=trace(wire,'M'+x+' '+start+'V'+end);
   if(pin)rails+='<text x="'+x+'" y="21" text-anchor="middle">'+wire+'</text>'+dot(wire,x,start);
  });
  test.gates.forEach(([op,...args],i)=>{
   const key='G'+(i+1),cy=y(i),x=lane(key);
   const connected=selected&&!path.has(key)?' dim':'';
   const wire=key===output?'M276 '+cy+'H327':'M276 '+cy+'H304V'+(cy+40)+'H'+x;
   links+=trace(key,wire)+dot(key,276,cy);
   gates+='<g class="component'+connected+(key===selected?' chosen':'')+'" data-gate="'+key+'"><rect x="172" y="'+(cy-24)+'" rx="8" width="104" height="48"/>'+
    '<text x="182" y="'+(cy-4)+'">'+key+' '+op+'</text><text class="operands" x="182" y="'+(cy+14)+'">'+args.join(' · ')+'</text>'+
    '<text class="bit" x="318" y="'+(cy-8)+'">'+values[key]+'</text></g>';
  });
  return '<svg viewBox="0 0 344 '+height+'" role="img" aria-label="Logic diagram. Lines with dots are connected. Output '+values[output]+'.">'+rails+links+gates+'</svg>';
 }
 const alternatives={
  alarm:[['NAND','A','B'],['AND','G1','A']],
  mux:[['XOR','A','B'],['AND','G1','S'],['XOR','A','G2']],
  carry:[['AND','A','B'],['AND','A','C'],['AND','B','C'],['OR','G1','G2'],['OR','G3','G4']],
  sum:[['XOR','B','C'],['XOR','G1','A']],
  equal:[['XOR','A','C'],['NOT','G1'],['XOR','B','D'],['NOT','G3'],['AND','G2','G4']]
 };
 const topologyAPI={references,alternatives,topology,diagram};
 if(typeof module!=='undefined')module.exports=topologyAPI;
 else window.SageTopology=topologyAPI;
})();
