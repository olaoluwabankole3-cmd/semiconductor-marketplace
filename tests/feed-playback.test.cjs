const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../assets/editorial.js'),'utf8');
function setup(){
 const handlers={},document={hidden:false,addEventListener(k,f){handlers[k]=f}};
 const navigator={connection:{saveData:false}},motion={matches:false};
 let notify;
 class Observer {
  constructor(cb){notify=(...pairs)=>cb(pairs.map(([target,intersectionRatio])=>({target,intersectionRatio,isIntersecting:intersectionRatio>0})),this)}
  disconnect(){}
  observe(){}
 }
 const window={matchMedia:()=>motion,IntersectionObserver:Observer,addEventListener(){}};
 const app={window,document,navigator,IntersectionObserver:Observer};
 vm.runInNewContext(source.slice(source.indexOf(' let watcher;'),source.indexOf(' async function mount('))+';observe({querySelectorAll:()=>[]})',app);
 const film=()=>({plays:0,isConnected:true,paused:true,play(){this.plays++;this.paused=false;return Promise.resolve()},pause(){this.paused=true},matches(){return true}});
 return {a:film(),b:film(),notify,motion,navigator,hide(value){document.hidden=value;handlers.visibilitychange()}};
}
test('Home playback respects manual controls and remutes on re-entry',()=>{
 const {a,b,notify,hide}=setup();
 notify([a,.5]);assert.equal(a.plays,0);
 notify([a,.6]);assert(a.muted&&!a.paused);
 a.muted=false;notify([a,.8]);assert.equal(a.muted,false);
 a.pause();notify([a,1]);hide(true);hide(false);assert.equal(a.plays,1);
 notify([a,0],[b,.9]);assert(!b.paused&&a.paused);
 notify([a,.95],[b,.4]);assert(b.paused&&a.muted&&!a.paused);
 notify([a,.35]);assert(!a.paused);
 notify([a,.25]);assert(a.paused);
});
test('Reduced motion, data saver and hidden tabs suppress autoplay',()=>{
 const {a,b,notify,motion,navigator,hide}=setup();
 motion.matches=true;notify([a,1]);assert(a.paused);
 motion.matches=false;navigator.connection.saveData=true;notify([a,0],[b,1]);assert(b.paused);
 navigator.connection.saveData=false;notify([b,0],[a,.8]);assert(!a.paused);
 hide(true);assert(a.paused);hide(false);assert(!a.paused&&a.muted);
});
test('Home defers video posters, captions and artwork until near the viewport',()=>{
 const window={};let notify;
 class Observer{
  constructor(cb){notify=target=>cb([{target,isIntersecting:true}],this)}
  observe(){}
  unobserve(){}
 }
 const ctx={window,IntersectionObserver:Observer,card:row=>row};
 vm.runInNewContext(source.slice(source.indexOf(' function homeCard'),source.indexOf(' function reader'))+';this.render=homeCard;this.prepare=prepareMedia',ctx);
 const html='<video poster="p.jpg"><track kind="captions" src="c.vtt"></video><img class="ed-artwork" loading="lazy" alt="Circuit" src="a.webp">';
 assert.equal(ctx.render(html),html);
 window.IntersectionObserver=Observer;
 const lazy=ctx.render(html);
 assert.doesNotMatch(lazy,/ (poster|src)="/);
 assert.match(lazy,/data-poster="p.jpg"/);
 assert.match(lazy,/data-src="c.vtt"/);
 assert.match(lazy,/data-src="a.webp"/);
 ctx.prepare({querySelectorAll:()=>[]});
 const track={dataset:{src:'c.vtt'},removeAttribute(){}};
 const video={isConnected:true,dataset:{poster:'p.jpg'},matches:()=>false,querySelectorAll:()=>[track],removeAttribute(){}};
 notify(video);assert.equal(video.poster,'p.jpg');assert.equal(track.src,'c.vtt');
 const img={isConnected:false,dataset:{src:'a.webp'},matches:()=>true,removeAttribute(){}};
 notify(img);assert.equal(img.src,undefined);
 img.isConnected=true;notify(img);assert.equal(img.src,'a.webp');
});
test('leaving Home cancels pending impressions without delaying visible cards',()=>{
 const tasks=new Map(),events=[];let notify;
 class Observer{
  constructor(cb){notify=(target,ratio)=>cb([{target,isIntersecting:!!ratio,intersectionRatio:ratio}],this)}
  disconnect(){} observe(){} unobserve(){}
 }
 const app={window:{IntersectionObserver:Observer,addEventListener(){}},document:{addEventListener(){}},IntersectionObserver:Observer,
  setTimeout(fn){tasks.set(fn,fn);return fn},clearTimeout(fn){tasks.delete(fn)},request(op,data){events.push(data.id);return Promise.resolve()}};
 vm.runInNewContext(source.slice(source.indexOf(' let watcher;'),source.indexOf(' async function mount('))+';observe({querySelectorAll:()=>[]})',app);
 const card={matches:()=>false,isConnected:true,dataset:{paper:'test'}};
 notify(card,.5);notify(card,0);assert.equal(tasks.size,0);
 notify(card,.6);card.isConnected=false;for(const fn of tasks.keys())fn();
 assert.equal(events.length,0);
 tasks.clear();card.isConnected=true;notify(card,.5);notify(card,.9);
 for(const fn of tasks.keys())fn();assert.deepEqual(events,['test']);
});
