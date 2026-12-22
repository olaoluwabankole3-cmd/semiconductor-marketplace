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
