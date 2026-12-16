const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

test('SAGE identity on public, member, tour and founder pages',()=>{
 for(const file of ['index.html','app/index.html','app/privacy.html','tour/index.html','tour/brief.html','founder/index.html','early-access/index.html','early-access/privacy.html']){
  const html=fs.readFileSync(file,'utf8');
  assert.match(html,/<title>[^<]*SAGE/,file);
  assert.match(html,/assets\/sage\.css/,file);
  assert.doesNotMatch(html,/fusein/i,file);
 }
});

test('Canvas paints the Circuit S above the moving lid in both layouts',()=>{
 const scene={window:{}};
 vm.runInNewContext(fs.readFileSync('assets/live-scene.js','utf8'),scene);
 const math=scene.maths();
 for(const [w,h] of [[320,720],[1440,900]]){
  const m=scene.model(w<500),colors=[];
  const ctx={beginPath(){},moveTo(){},lineTo(){},closePath(){},fillRect(){},fill(){colors.push(this.fillStyle)}};
  const renderer=scene.fallback({width:w,height:h,getContext:()=>ctx},m,math);
  const parts=math.state(.25);
  renderer.render(math.camera(.25,w,h),parts);
  const composite=colors.slice();
  assert.ok(composite.length);
  colors.length=0;
  renderer.render(math.camera(.25,w,h),parts.filter(p=>p.name==='lid'));
  assert.ok(colors.length>0);
  assert.deepEqual(composite.slice(-colors.length),colors);
  assert.ok(!math.state(.8).some(p=>p.name==='lid'));
 }
});
