'use strict';
(()=>{
 const get=s=>document.querySelector(s);
 function update(){
  const invert=get('[name=mute]:checked').value==='invert';
  const op=get('[name=gate]:checked').value;
  const gates=invert?[['NOT','B'],[op,'A','G1']]:[[op,'A','B']];
  const result=window.SageLogic.simulate('alarm',gates);
  get('#inverter').textContent=invert?'NOT':'B';
  get('#operator').textContent=op;
  get('tbody').replaceChildren(...result.rows.map(row=>{
   const tr=document.createElement('tr');
   for(const value of [...row.input,row.expected,row.out,row.pass?'Pass':'Fail']){
    const cell=tr.insertCell();cell.textContent=value;
   }
   tr.className=row.pass?'pass':'fail';
   return tr;
  }));
  const miss=result.rows.find(r=>!r.pass);
  get('#score').textContent=result.passed+' / 4 tests passed';
  get('#feedback').textContent=result.ok?'Solved. The alarm turns on only when motion is detected and mute is off.':
   'When the sensor is '+(miss.values.A?'on':'off')+' and mute is '+(miss.values.B?'on':'off')+', the alarm should '+(miss.expected?'sound.':'stay silent.');
 }
 document.addEventListener('change',update);
 window.addEventListener('pageshow',update);
 update();
})();
