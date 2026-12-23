const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const fedora='https://peertube.linuxrocks.online/videos/watch/';
const blender='https://video.blender.org/videos/watch/';
const first='3a5b81f0-3d08-4f34-90cd-cf0233d45331',second='a9c20fbb-65ac-4d57-b439-fcb1883107b2';
async function render(url){
 const window={},document={querySelector:()=>null,querySelectorAll:()=>[],createElement:()=>({dataset:{},focus(){}})};
 const items=[{title:'Episode',topic:'PeerTube',kind:'Video',date:'2026-12-01',source:'Channel',url}];
 vm.runInNewContext(fs.readFileSync('app/pulse.js','utf8'),{window,document,AbortSignal,fetch:async()=>({ok:true,json:async()=>({items})})});
 let card,frame;
 const post={matches:()=>true,after(node){card=node}};
 await window.SagePulse.blend({isConnected:true,dataset:{},children:[post],querySelector:()=>null});
 assert.equal(frame,undefined);
 const button={dataset:{video:url},after(f){frame=f},getAttribute:()=>''};
 card.onclick({target:{closest:()=>button}});
 return {html:card.innerHTML,src:frame?.src};
}
test('Fedora episodes disclose the alternate player and retain PeerTube attribution',async()=>{
 for(const [id,video] of [[first,'STX4JWvjSls'],[second,'HPpL1VwHtBs']]){
  const {html,src}=await render(fedora+id);
  assert(html.includes('Play via YouTube · Fedora Project'));
  assert(html.includes('class="sp-out" href="'+fedora+id+'"'));
  assert(html.includes('Open on PeerTube'));
  assert.equal(src,'https://www.youtube-nocookie.com/embed/'+video+'?autoplay=1&playsinline=1');
 }
});
test('both known PeerTube hosts use their own player for videos without a verified mirror',async()=>{
 const other='2e40829d-7a1f-458f-b002-c1bd8cd32076';
 const {src,html}=await render(fedora+other);
 assert.equal(src,fedora.replace('/watch/','/embed/')+other+'?p2p=0&autoplay=1');
 assert(html.includes('Open on PeerTube'));
 assert.equal((await render(blender+other)).src,blender.replace('/watch/','/embed/')+other+'?p2p=0&autoplay=1');
 assert.equal((await render(fedora+first+'?other')).src,undefined);
});
