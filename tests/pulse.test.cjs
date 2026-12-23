const test=require('node:test'),assert=require('node:assert/strict');
const {extract,mix,sources}=require('../lib/pulse.cjs');
const now=Date.parse('2026-12-22');
test('Pulse accepts only valid channel IDs and relevant, recent video titles',()=>{
 const entry=(id,title='Chip fabrication',date='2026-12-21')=>'<entry><title>'+title+'</title><published>'+date+'</published><yt:videoId>'+id+'</yt:videoId></entry>';
 const rows=extract(entry('abc45678901')+entry('bad?x=y')+entry('12345678901','Company party')+entry('abcdefghijk','Chip design','2027-01-01'),sources[6],now);
 assert.equal(rows.length,1);
 assert.equal(rows[0].url,'https://www.youtube.com/watch?v=abc45678901');
});
test('Pulse identifies preprints and rejects off-site URLs',()=>{
 const xml='<pubDate>2026-12-21</pubDate><item><title>HBM memory</title><link>https://arxiv.org/abs/2612.12345</link></item>';
 assert.equal(extract(xml,sources[5],now)[0].topic,'Preprint');
 assert.deepEqual(extract(xml.replace('arxiv.org','arxiv.org.invalid'),sources[5],now),[]);
});
test('Pulse mixes formats and deduplicates titles and URLs',()=>{
 const rows=['Research','News','Video'].map(kind=>({title:kind,url:kind,kind,date:'2026-12-01'}));
 assert.deepEqual(mix([...rows,{...rows[0],title:'Another title'},{...rows[1],title:'NEWS!',url:'copy'}]).map(x=>x.kind),['News','Video','Research']);
});
test('Pulse rotates video sources before showing another clip from the same channel',()=>{
 const rows=['Micron','Micron','ASML','Arm'].map((source,i)=>({source,title:'Chip '+i,url:'url'+i,kind:'Video',date:'2026-12-0'+(4-i)}));
 assert.deepEqual(mix(rows).map(x=>x.source),['Micron','ASML','Arm','Micron']);
});
test('Pulse keeps engineering videos and skips corporate event recaps',()=>{
 const clip=title=>'<entry><title>'+title+'</title><published>2026-12-12</published><yt:videoId>abc45678901</yt:videoId></entry>';
 const rows=extract(clip('LTspice for op amps')+clip('Memory welcome ceremony')+clip('Holiday greetings from our fab'),sources[6],now);
 assert.deepEqual(rows.map(x=>x.title),['LTspice for op amps']);
});
test('Pulse leads Home with three unique cards per post across pages',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),window={};
 const data=Array.from({length:40},(_,i)=>({kind:['Video','News','Research'][i%3],title:'Story '+i,url:'https://example.com/'+i,source:'QA',date:'2026-12-21'}));
 const document={querySelector:()=>null,createElement:()=>({dataset:{}})};
 vm.runInNewContext(fs.readFileSync('app/pulse.js','utf8'),{window,document,AbortSignal,fetch:async()=>({ok:true,json:async()=>({items:data})})});
 const list={isConnected:true,dataset:{},children:[],querySelector(sel){
  return this.children.find(x=>x.dataset&&sel==='[data-pulse-slot="'+x.dataset.pulseSlot+'"]');
 }};
 function add(n){
  for(let i=0;i<n;i++)list.children.push({matches:()=>true,before(node){node.matches=()=>false;list.children.splice(list.children.indexOf(this),0,node)}});
 }
 add(6);
 const original=list.children.slice();
 await window.SagePulse.blend(list);
 add(6);
 await window.SagePulse.blend(list);
 await window.SagePulse.blend(list);
 assert.equal(list.children.map(x=>x.dataset?'P':'M').join(''),'PPPM'.repeat(12));
 assert.deepEqual(list.children.filter(x=>!x.dataset).slice(0,6),original);
 assert.equal(new Set(list.children.filter(x=>x.dataset).map(x=>x.innerHTML)).size,36);
});
test('production Pulse uses only public video links for outage fallback and isolates embeds',()=>{
 const clips=require('../lib/pulse-videos.json').items;
 assert.ok(clips.length>0);
 for(const clip of clips){
  assert.equal(clip.kind,'Video');
  assert.match(clip.url,/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
  assert.ok(sources.some(([name,,kind])=>kind==='Video'&&name===clip.source));
 }
 for(const rule of require('../vercel.json').headers){
  const policy=rule.headers.find(x=>x.key==='Content-Security-Policy').value;
  assert.equal(policy.includes('frame-src https://www.youtube-nocookie.com'),rule.source==='/app(.*)');
 }
});
test('Pulse does not wait for member listings and keeps account counters',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 const source=fs.readFileSync('app/work.js','utf8');
 const segment=source.slice(source.indexOf(' const publicFeed='),source.indexOf(' if(privateView&&',source.indexOf(' const publicFeed=')));
 const center={unread:2};
 for(const discussions of [true,false]){
  const result=await vm.runInNewContext('(async()=>{'+segment+'return listing})()',{
   section:'Home',filters:{news:true,discussions},tour:false,privateView:false,center,
   api:()=>assert.fail('unnecessary member request')
  });
  assert.equal(result.counts,center);assert.equal(result.rows.length,0);
 }
});
