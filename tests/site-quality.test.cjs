const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const pages=['index.html','404.html','tour/index.html','tour/brief.html','tour/lab.html','app/index.html','app/privacy.html','founder/index.html','early-access/index.html','early-access/privacy.html'];
pages.push('ecosystem/index.html','products/index.html','how-it-works/index.html','about/index.html','faq/index.html',...['network','academy','marketplace','careers','industry'].map(product=>'products/'+product+'/index.html'));
const read=file=>fs.readFileSync(file,'utf8');
test('page titles, descriptions, favicons and linked logos',()=>{
 const seen=new Set();
 for(const file of pages){
  const page=read(file);
  const title=page.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title?.includes('SAGE')&&!seen.has(title),file);
  seen.add(title);
  assert.match(page,/<meta name="description" content="[^"]{25,180}"/,file);
  assert.match(page,/<link rel="icon"/,file);
  assert.match(page,/<a [^>]*href="[^"]+"[^>]*>\s*<img [^>]*logo\.svg/,file);
  assert.doesNotMatch(page,/lorem ipsum|yourcompany\.com|href="#"/i);
 }
});
test('internal navigation, stylesheet and script targets exist',()=>{
 for(const file of pages){
  const page=read(file);
  for(const [,value] of page.matchAll(/<(?:script|link|a|img)\b[^>]*?\s(?:href|src)="([^"]+)"/g)){
   const url=new URL(value,'https://sagenetwork.site/'+file);
   if(url.origin!=='https://sagenetwork.site')continue;
   const dest=url.pathname.slice(1)+(url.pathname.endsWith('/')?'index.html':'');
   assert.ok(fs.existsSync(dest),file+' links to '+dest);
   if(url.hash&&url.hash!=='#activate')assert.ok(read(dest).includes('id="'+url.hash.slice(1)+'"'),file+' '+value);
  }
 }
});
test('member controls have handlers and build uses compact imagery',()=>{
 const js=read('app/work.js'),actions=new Set([...js.matchAll(/case '([^']+)':/g)].map(x=>x[1]));
 const api=read('api/member.js');
 for(const [,name] of js.matchAll(/(?:btn\('|form\('|data-action=")([a-zA-Z]+)['"]/g)){
  assert.ok(actions.has(name)||api.includes("'"+name+"'"),name);
 }
 for(const img of fs.readdirSync('assets').filter(file=>file.endsWith('.webp'))){
  assert.ok(fs.statSync('assets/'+img).size<160*1024,img);
 }
});
test('public mission uses the member simulator and keeps practice local',()=>{
 const demo=read('tour/lab.html'),script=read('tour/lab.js');
 assert.ok(demo.includes('/app/logic.js')&&demo.includes('join=1&amp;role=Design'));
 assert.doesNotMatch(script,/fetch\(|XMLHttpRequest|localStorage|sessionStorage|cookie/);
 const logic=require('../app/logic.js');
 const wins=[];
 for(const op of ['AND','OR','XOR'])for(const invert of [true,false]){
  const run=logic.simulate('alarm',invert?[['NOT','B'],[op,'A','G1']]:[[op,'A','B']]);
  if(run.ok)wins.push([op,invert]);
 }
 assert.deepEqual(wins,[['AND',true]]);
 assert.doesNotMatch(read('sitemap.xml'),/founder|\/app\/|brief.html/);
});
