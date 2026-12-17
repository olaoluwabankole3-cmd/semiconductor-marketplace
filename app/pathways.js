'use strict';
(function(){
 const tracks=[
  ['Digital logic',['digital logic','digital design','logic gates','boolean logic','combinational logic'],['nand','hdl'],'Draw a truth table, implement it with gates and explain one alternative circuit.'],
  ['RTL design',['rtl','rtl design','verilog','systemverilog','vhdl','hdl'],['hdl','nand'],'Implement a selector in HDL and publish a waveform showing both select states.'],
  ['Verification',['verification','uvm','cocotb','testbench','assertions','formal verification'],['cocotb','hdl'],'Write a testbench that catches a deliberate fault. Share the smallest failing input and the fix.'],
  ['FPGA',['fpga','vivado','quartus','yosys'],['hdl','nand'],'Synthesize a small RTL block and document the target device, resource usage and timing constraints.'],
  ['Physical design',['physical design','floorplanning','timing closure','openroad','place and route','sta'],['openroad'],'Compare two floorplans for one public design and explain what changed in the timing report.'],
  ['Analog design',['analog','analogue','mixed signal','spice','adc','dac'],[],'Sweep an amplifier input in simulation and explain how you identified clipping.'],
  ['Embedded systems',['embedded','embedded systems','firmware','rtos','microcontroller','risc-v'],['riscv'],'Document a peripheral driver and show how you tested a timeout or error path.'],
  ['Packaging',['packaging','chiplet','chiplets','interposer','advanced packaging'],['semi'],'Compare two packages for a public device and explain the thermal and routing trade-offs.']
 ];
 const words=s=>' '+String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ';
 function matches(text){
  const normalized=words(text);
  return tracks.flatMap(([name,terms])=>{
   const term=terms.find(t=>normalized.includes(words(t)));
   return term?[{name,term}]:[];
  });
 }
 function evidence(profile,data){
  const listed=new Set(matches([profile.discipline,profile.skills].join(' ')).map(x=>x.name));
  return tracks.map(([name])=>{
   const peers=data.evidence.find(x=>x.skill===name)?.peers||0;
   const solved=name==='Digital logic'?data.progress.solved.length:0;
   return {name,peers,solved,listed:listed.has(name)};
  });
 }
 function suggest(profile,data,library={}){
  const signals=evidence(profile,data);
  const track=tracks.find(x=>x[0]===data.focus)||tracks.find(x=>x[0]===data.evidence[0]?.skill)||
   tracks.find(x=>x[0]===matches(profile.discipline)[0]?.name)||tracks.find((_,i)=>signals[i].listed)||tracks[0];
  const solved=new Set(data.progress.solved.map(s=>s.key));
  const next=['alarm','mux','sum','carry','equal'].find(k=>!solved.has(k));
  const relevant=track[2].filter(key=>library[key]!=='Done');
  return {name:track[0],signals,exercise:track[3],resource:relevant.find(k=>library[k]==='In progress')||relevant[0],
   next:['Digital logic','RTL design','Verification','FPGA'].includes(track[0])?next:null};
 }
 const kit={tracks,matches,evidence,suggest};
 if(typeof module!=='undefined')module.exports=kit;else window.SagePaths=kit;
})();
