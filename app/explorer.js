'use strict';
const chipExplorer=(()=>{
 const engine=window.SageLogic,{references,alternatives,diagram,topology}=window.SageTopology;
 const families=engine.missions;
 const reference=(key,alt=false)=>({example:true,alt,test:engine.simulate(key,(alt?alternatives:references)[key])});
 const author=x=>x.example?(x.alt?'SAGE alternate':'SAGE reference'):x.row.profiles?.name||'Member';
 const describe=x=>{
  const t=x.test,{path,depth}=topology(t);
  const used=t.gates.filter((_,i)=>path.has('G'+(i+1))).length;
  return used+'/'+t.gates.length+' gates used · Depth '+depth;
 };
 const tag=x=>x.example?'':'<small class="dna-id">'+esc(engine.identity(x.row)).replace(/(\d{4})-(\d\d)-(\d\d)/,'<time>$1‑$2‑$3</time>')+'</small>';
 let first,second,items=[],index=0,trace='',family='',page=0;
 function clear(){first=second=null;items=[];index=page=0;trace=family='';}
 const shell=html=>openEditor('<section class="dna">'+html+'</section>');
 const option=(v,label,current)=>'<option value="'+v+'"'+(v===current?' selected':'')+'>'+label+'</option>';
 const picker=()=>'<label>Logic family<select id="dna-family">'+option('','All logic families',family)+families.map(m=>option(m.key,m.title,family)).join('')+'</select></label>';
 const tile=(x,i,action)=>'<button class="dna-tile" type="button" data-action="'+action+'" data-id="'+i+'"><span>'+esc(x.row?.projectName||x.test.m.title)+tag(x)+'<small>'+(x.row?.projectName?esc(x.test.m.title)+' · ':'')+esc(author(x))+' · '+describe(x)+'</small></span>'+engine.signature(x.test)+'<span aria-hidden="true">↗</span></button>';
 async function browse(key='',skip=0,mode='browse'){
  const compare=mode!=='browse';
  const r=await api('explorer',{key,skip});
  if(!compare){family=key;page=skip;}
  items=r.items.map(row=>({row,test:engine.inspect(row)})).filter(x=>x.test&&(!compare||x.row.id!==first.row?.id));
  const samples=compare?(mode==='pair'?[reference(key)]:[reference(key),reference(key,true)].filter(x=>!first.example||first.alt!==x.alt)):
   families.filter(m=>!key||key===m.key).map(m=>reference(m.key));
  const refs=samples.map((x,i)=>tile(x,items.length+i,'dnaPick')).join('');
  const members=items.map((x,i)=>tile(x,i,'dnaPick')).join('');
  items.push(...samples);
  const heading=compare?(mode==='pair'?'Complete the full adder':'Compare implementations'):'Chip DNA Explorer';
  shell((compare?btn('dnaReturn','← Current circuit'):'<small>Digital logic lab · Beta</small>')+'<h2>'+heading+'</h2>'+(compare?'':'<p>Choose a circuit and switch its inputs to see what changes.</p><details><summary>How to read the traces</summary><p>Traces show output Y in binary input order. Compare logic only. Timing and power are outside this model.</p></details>')+
   (compare?'<p>'+esc(first.test.m.title)+' · '+esc(author(first))+'</p>':picker())+
   (members?((me.cohort||me.privateCircuits)?'<h3>Private designs</h3>':'<h3>Member designs</h3>')+members:'')+
   (skip?btn('dnaPage','Previous',mode+'|'+key+'|'+(skip-12)):'')+(r.more?btn('dnaPage','Next',mode+'|'+key+'|'+(skip+12)):'')+
   '<h3>Reference circuits</h3>'+refs);
  for(const x of items)x.mode=mode;
 }
 function open(x){
  if(!x?.test?.ok)throw Error('This circuit is no longer available.');
  if(x.mode==='compare'||x.mode==='pair'){second=x;}
  else {first=x;second=null;index=0;}
  trace='';render();
 }
 function panel(x,primary){
  const t=x.test,{depth,counts,uses}=topology(t),r=t.rows[index];
  const unused=t.gates.map((_,i)=>'G'+(i+1)).filter(g=>!topology(t).path.has(g));
  const by=x.example?'<small>'+author(x)+'</small>':btn('dnaPerson',author(x),x.row.owner);
  const pick=primary?'<label>Trace a signal<select id="dna-trace">'+option('','All gates',trace)+t.gates.map(([op],i)=>option('G'+(i+1),'G'+(i+1)+' · '+op,trace)).join('')+'</select></label>':'';
  const explain={AND:'Both inputs must be high.',OR:'At least one input must be high.',NOT:'Inverts its input.',XOR:'Exactly one input must be high.',NAND:'Low only when both inputs are high.'};
  const gate=primary&&trace?t.gates[Number(trace.slice(1))-1]:null;
  const info=gate?'<p><strong>'+trace+' · '+gate[0]+'</strong> '+explain[gate[0]]+' '+gate.slice(1).map(a=>a+' = '+r.values[a]).join(', ')+'. Feeds '+(uses[trace].join(', ')||(trace===t.wires.at(-1)?'Y':'no other gate'))+'.</p>':'';
  return '<section class="dna-panel">'+(x.row?.projectName?'<strong>'+esc(x.row.projectName)+'</strong>':'')+tag(x)+'<div class="dna-by">'+by+'<span>'+describe(x)+'</span></div>'+
   '<div class="dna-die'+(primary?' primary-die':'')+'"><div class="dna-readout"><span>'+t.m.title+'</span><span>Y = '+r.out+'</span></div>'+diagram(t,index,primary?trace:'')+
   '<div class="dna-parts">'+Object.entries(counts).map(([k,n])=>n+' × '+k).join(' &nbsp; ')+'</div></div>'+(unused.length?'<p class="dna-unused">Unused gates · '+unused.join(', ')+'</p>':'')+pick+info+
   (x.row?'<p>'+esc(x.row.details)+'</p>'+btn('repProject','Peer reviews',x.row.id)+((me.cohort||me.privateCircuits)?'':btn('comments','Discuss',x.row.id)):'')+'</section>';
 }
 function render(keep=false){
  const t=first.test,r=t.rows[index],m=t.m,other=second?.test,paired=other&&m.key!==other.m.key;
  const canPair=['sum','carry'].includes(m.key);
  const out=paired?(m.key==='sum'?r.out+2*other.rows[index].out:2*r.out+other.rows[index].out):r.out;
  const headline=paired?'Full adder':m.title;
  const pins=[...m.pins].map((pin,i)=>'<button type="button" data-pin="'+pin+'" data-action="toggleLogic" data-id="'+(index^(1<<(m.pins.length-i-1)))+'" aria-pressed="'+(r.input[i]==='1')+'">'+pin+' '+r.input[i]+'</button>').join('');
  const comparison=engine.compare(t,other);
  const summary=paired?'Sum + 2 × Carry = ':other?'Y₁ '+r.out+' · Y₂ ':'Output Y = ';
  const stats=other?'<div class="dna-stats">'+[first,second].map((x,i)=>'<div><strong>'+esc(paired?x.test.m.title:'Design '+(i+1))+'</strong><br>'+describe(x)+'</div>').join('')+'</div>':'';
  const html=btn('dnaBrowse','← Chip DNA Explorer')+'<h2>'+headline+'</h2><p>'+(paired?'Three one-bit inputs drive separate sum and carry circuits. The combined result ranges from 0 to 3.':m.brief)+'</p>'+
   '<div class="dna-control"><div>'+pins+'</div><output aria-live="polite">'+summary+'<b>'+out+'</b></output></div>'+
   (other?'<p>'+(paired?'Expected is the decimal sum of the three input bits.':comparison.passed+'/'+t.rows.length+' matching outputs · '+(comparison.firstMismatch<0?'':'First mismatch at '+t.rows[comparison.firstMismatch].input+' · ')+engine.gateDelta(t,other))+'</p>':'')+
   stats+'<div class="dna-layout'+(other?' two':'')+'">'+panel(first,true)+(other?panel(second,false):'')+'</div>'+
   '<p class="dna-legend">Used gates drive Y. Bright traces carry 1. Dots mark connections. Depth counts gate stages to Y, without physical timing.</p>'+
   (other?btn('dnaSingle','Remove second circuit'):btn('dnaCompare','Compare designs')+(canPair?btn('dnaPair','Build a full adder') :''))+
   '<details class="dna-table"><summary>Truth table · '+t.rows.length+' combinations</summary><table><thead><tr><th>'+[...m.pins].join(' ')+'</th><th>Expected</th><th>'+(paired?m.key:other?'Y₁':'Y')+'</th>'+(other?'<th>'+(paired?other.m.key:'Y₂')+'</th>':'')+'</tr></thead><tbody>'+
   t.rows.map((a,i)=>'<tr'+(i===index?' class="active"':'')+'><td>'+btn('toggleLogic',[...a.input].join(' '),i)+'</td><td>'+(paired?[...a.input].reduce((s,v)=>s+Number(v),0):a.expected)+'</td><td>'+a.out+'</td>'+(other?'<td>'+other.rows[i].out+'</td>':'')+'</tr>').join('')+
   '</tbody></table></details>'+btn('buildLogic','Try '+m.title,m.key,'primary');
  if(!keep){shell(html);return;}
  const top=modal.scrollTop,expanded=$('.dna-table').open,pin=document.activeElement?.dataset.pin,select=document.activeElement?.id==='dna-trace';
  $('.dna').innerHTML=html;$('.dna-table').open=expanded;
  if(select)$('#dna-trace').focus({preventScroll:true});
  else if(pin)$('[data-pin="'+pin+'"]')?.focus({preventScroll:true});
  modal.scrollTop=top;
 }
 async function handle(action,id){
  switch(action){
   case 'dnaBrowse':return browse(family,page);
   case 'dnaPage':{const [mode,key,n]=id.split('|');return browse(key,Number(n),mode);}
   case 'dnaPick':return open(items[Number(id)]);
   case 'dnaCompare':return browse(first.test.m.key,0,'compare');
   case 'dnaPair':return browse(first.test.m.key==='sum'?'carry':'sum',0,'pair');
   case 'dnaSingle':second=null;trace='';return render();
   case 'dnaReturn':return render();
   case 'dnaPerson':modal.close();return act('person',id);
   case 'toggleLogic':index=Number(id);return render(true);
  }
 }
 document.addEventListener('change',e=>{
  if(e.target.id==='dna-family')run(()=>browse(e.target.value));
  if(e.target.id==='dna-trace'){trace=e.target.value;render(true);}
 });
 document.addEventListener('click',e=>{
  const chip=e.target.closest('.primary-die [data-gate]');
  if(chip){trace=trace===chip.dataset.gate?'':chip.dataset.gate;render(true);}
 });
 return {handle,clear,inspect:(row)=>open({row,test:engine.inspect(row)})};
})();
