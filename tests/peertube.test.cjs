const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const fedora='https://peertube.linuxrocks.online/videos/watch/';
const blender='https://video.blender.org/videos/watch/';
const first='3a5b81f0-3d08-4f34-90cd-cf0233d45331',second='a9c20fbb-65ac-4d57-b439-fcb1883107b2';
async function render(url,topic='PeerTube',mediaUrl){
 const window={},document={querySelector:()=>null,querySelectorAll:()=>[],createElement:tag=>({tag,dataset:{},focus(){},play:async()=>{},setAttribute(){},addEventListener(){}})};
 const items=[{title:'Episode',topic,kind:'Video',date:'2026-12-01',source:'Channel',url,mediaUrl}];
 vm.runInNewContext(fs.readFileSync('app/pulse.js','utf8'),{window,document,AbortSignal,fetch:async()=>({ok:true,json:async()=>({items})})});
 let card,frame;
 const post={matches:()=>true,before(node){card=node}};
 await window.SagePulse.blend({isConnected:true,dataset:{},children:[post],querySelector:()=>null});
 assert.equal(frame,undefined);
 const button={dataset:{video:url,media:mediaUrl},after(f){frame=f},getAttribute:()=>''};
 card.onclick({target:{closest:()=>button}});
 return {html:card.innerHTML,src:frame?.src,tag:frame?.tag,controls:frame?.controls};
}
test('Fedora episodes disclose the alternate player and retain PeerTube attribution',async()=>{
 for(const [id,video] of [[first,'STX4JWvjSls'],[second,'HPpL1VwHtBs']]){
  const {html,src}=await render(fedora+id);
  assert(html.includes('Play via YouTube · Fedora Project'));
  assert(html.includes('class="sp-out" href="'+fedora+id+'"'));
  assert(html.includes('Watch on PeerTube'));
  assert.equal(src,'https://www.youtube-nocookie.com/embed/'+video+'?autoplay=1&playsinline=1');
 }
});
test('both known PeerTube hosts use their own player for videos without a verified mirror',async()=>{
 const other='2e40829d-7a1f-458f-b002-c1bd8cd32076';
 const {src,html}=await render(fedora+other);
 assert.equal(src,fedora.replace('/watch/','/embed/')+other+'?p2p=0&autoplay=1');
 assert(html.includes('Watch on PeerTube'));
 assert.equal((await render(blender+other)).src,blender.replace('/watch/','/embed/')+other+'?p2p=0&autoplay=1');
 assert.equal((await render(fedora+first+'?other')).src,undefined);
});

test('FOSDEM uses native controls and keeps its talk page behind the Watch on link',async()=>{
 const page='https://fosdem.org/2026/schedule/event/an-event/';
 const media='https://video.fosdem.org/2026/a-room/an-event.mp4';
 const {html,src,tag,controls}=await render(page,'FOSDEM',media);
 assert.equal(src,media);
 assert.equal(tag,'video');
 assert.equal(controls,true);
 assert(html.includes('<h3>Episode</h3>'));
 assert(html.includes('Watch on FOSDEM'));
 assert(html.includes('class="sp-out" href="'+page+'"'));
 for(const blocked of [media.replace('2026','2025'),media.replace('video.fosdem.org','media.invalid'),media+'?redirect=1']){
  assert.equal((await render(page,'FOSDEM',blocked)).src,undefined);
 }
});

test('a Dailymotion card without a working embed only links out from Watch on',async()=>{
 const page='https://www.dailymotion.com/video/xc7syda';
 const {html,src}=await render(page,'Dailymotion');
 assert.equal(src,undefined);
 assert(html.includes('<h3>Episode</h3>'));
 assert(!html.includes('data-video='));
 assert(html.includes('Watch on Dailymotion'));
 assert.equal(html.split(page).length,2);
});
