(() => {
 const labels=['All','News','Research','Video'];
 const pageSize=12,refreshAfter=300000;
 let cache,pending;
 const encode=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const date=s=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
 async function load(){
  if(cache&&Date.now()-cache.at<refreshAfter)return cache;
  if(!pending)pending=fetch('/api/wire?pulse=1',{credentials:'omit',cache:'no-cache',signal:AbortSignal.timeout(10000)})
   .then(async r=>{
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!data.items?.length)throw Error();
    cache={...data,items:unique([...data.items,...(Array.isArray(data.more)?data.more:[])]),at:Date.now()};
    return cache;
   }).finally(()=>{pending=null});
  return pending;
 }
 // Keep the source URL as the discussion identity. Only use a mirror when
 // the publisher, episode title and runtime have been checked individually.
 const fedoraMirrors=new Map([
  ['https://peertube.linuxrocks.online/videos/watch/3a5b81f0-3d08-4f34-90cd-cf0233d45331','STX4JWvjSls'],
  ['https://peertube.linuxrocks.online/videos/watch/a9c20fbb-65ac-4d57-b439-fcb1883107b2','HPpL1VwHtBs']
 ]);
 function player(url,automatic=false){
  if(fedoraMirrors.has(url))url='https://www.youtube.com/watch?v='+fedoraMirrors.get(url);
  const yt=/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url);
  if(yt)return 'https://www.youtube-nocookie.com/embed/'+yt[1]+'?autoplay=1&playsinline=1'+(automatic?'&mute=1':'');
  const sky=/^https:\/\/bsky\.app\/profile\/(did:plc:[a-z2-7]{24})\/post\/([a-z2-7]{13})$/.exec(url);
  if(sky)return 'https://embed.bsky.app/embed/'+sky[1]+'/app.bsky.feed.post/'+sky[2]+'?colorMode='+(document.documentElement?.classList?.contains('sage-dark')?'dark':'light')+'&id=sage';
  const peer=/^https:\/\/(video\.blender\.org|peertube\.linuxrocks\.online)\/videos\/watch\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(url);
  if(peer)return 'https://'+peer[1]+'/videos/embed/'+peer[2]+'?p2p=0&autoplay=1'+(automatic?'&muted=1':'');
  return '';
 }
 function fosdemMedia(url,media){
  const talk=/^https:\/\/fosdem\.org\/(20\d\d)\/schedule\/event\/[\w%-]+\/$/.exec(url);
  const file=/^https:\/\/video\.fosdem\.org\/(20\d\d)\/[\w.%/-]+\.(?:mp4|webm)$/i.exec(media);
  return talk&&file&&talk[1]===file[1]?media:'';
 }
 // Remember only fingerprints of visible, public cards on this browser.
 const storage='sage-pulse-seen-v1';
 function key(value){
  let h=2166136261;
  for(const c of value)h=Math.imul(h^c.charCodeAt(0),16777619);
  return h.toString(36);
 }
 function history(){
  try{return new Map(JSON.parse(window.localStorage.getItem(storage)||'[]').filter(([,at])=>Date.now()-at<120*86400000))}catch{return new Map()}
 }
 const seen=history();
 const timers=new WeakMap(),watched=new WeakSet();
 const observer=window.IntersectionObserver&&new IntersectionObserver(entries=>{
  for(const {target,intersectionRatio} of entries){
   clearTimeout(timers.get(target));
   if(intersectionRatio<.45)continue;
   timers.set(target,setTimeout(()=>{
    if(!target.isConnected||document.hidden)return;
    const items=history();
    for(const hash of target.dataset.fingerprint.split(' ')){
     seen.set(hash,Date.now());items.set(hash,Date.now());
    }
    try{window.localStorage.setItem(storage,JSON.stringify([...items].slice(-2400)))}catch{}
    observer.unobserve(target);
   },1600));
  }
 },{threshold:.45});
 function watch(root){
  watchVideos(root);
  if(observer)for(const card of root.querySelectorAll('[data-fingerprint]')){
   if(watched.has(card))continue;
   watched.add(card);
   observer.observe(card);
  }
 }
 const fingerprints=x=>[key(x.url),key(x.title.toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu,''))];
 function unique(rows,excluded=new Set()){
  const known=new Set(excluded);
  return rows.filter(row=>{
   if(!row||typeof row.title!=='string'||!row.title.trim()||!['News','Research','Video'].includes(row.kind)||
      typeof row.url!=='string'||!/^https:\/\//i.test(row.url)||!Number.isFinite(Date.parse(row.date)))return false;
   const ids=fingerprints(row);
   if(ids.some(id=>known.has(id)))return false;
   ids.forEach(id=>known.add(id));
   return true;
  });
 }
 const illustrations=['wafer','traces','contours'];
 function story(x){
  const video=x.kind==='Video',media=video&&x.topic==='FOSDEM'&&fosdemMedia(x.url,x.mediaUrl);
  const playable=media||(video&&player(x.url));
  const autoplay=playable&&x.topic!=='Bluesky';
  const provider=fedoraMirrors.has(x.url)?'YouTube · Fedora Project':encode(x.topic);
  const href=encode(x.url);
  const link='href="'+href+'" target="_blank" rel="noopener noreferrer"';
  const variant=illustrations[(parseInt(key(x.url),36)>>>0)%illustrations.length];
  const illustration=x.kind==='Research'?'research':variant;
  const cover=video?'<h3>'+encode(x.title)+'</h3>':
   '<a class="sp-cover sp-cover--'+illustration+'" '+link+'><span class="sp-cover-label">'+encode(x.topic||x.kind)+'</span>'+
   '<h3>'+encode(x.title)+'</h3></a>';
  const action=video?'Watch on '+encode(x.topic):x.kind==='Research'?'Read paper':'Read story';
  return '<article class="sp-story sp-story--'+x.kind.toLowerCase()+'"'+(x.topic==='FOSDEM'?' data-link-only':'')+
   ' data-fingerprint="'+fingerprints(x).join(' ')+'">'+
   '<div class="sp-credit"><strong>'+encode(x.source)+'</strong><time datetime="'+encode(x.date)+'">'+date(x.date)+'</time></div>'+
   cover+(playable?'<div class="sp-screen'+(x.portrait===true?' sp-screen--portrait':'')+'"><button type="button"'+(autoplay?' data-autoplay':'')+' data-video="'+href+'"'+(media?' data-media="'+encode(media)+'"':'')+
   ' aria-label="Play '+encode(x.title)+
   ' via '+provider+'"><span aria-hidden="true"></span> '+(x.topic==='Bluesky'?'View video post':'Play via '+provider)+'</button></div>':'')+
   '<a class="sp-out" '+link+'>'+action+' <span class="sp-arrow" aria-hidden="true"></span></a></article>';
 }
 async function mount(root,{embedded=false,omit=[]}={}){
  if(!root)return;
  root.classList.add('sage-pulse');
  root.innerHTML='<p role="status">Checking publishers…</p>';
  let data;
  try{data=await load()}catch{
   root.innerHTML='<p role="status">Pulse is temporarily unavailable.</p><button type="button">Try again</button>';
   root.querySelector('button').onclick=()=>mount(root,{embedded,omit});
   return;
  }
  if(!root.isConnected)return;
  let selected='All',loading=false,rows=[];
  const excluded=new Set([...seen.keys(),...history().keys(),...omit]);
  const rendered=new Set();
  root.innerHTML=(embedded?'':'<div class="sp-head"><h2>SAGE <em>Pulse</em></h2></div>'+
   '<div class="sp-tabs">'+[...labels,...(data.items.some(row=>row.short===true)?['Shorts']:[])].map(k=>'<button type="button" data-kind="'+k+'">'+k+'</button>').join('')+'</div>')+
   '<div class="sp-stories"></div><p class="sp-note" role="status" hidden></p>'+
   '<button type="button" class="sp-more">Load more</button>';
  const filter=document.createElement('select');
  filter.className='sp-platform';
  filter.setAttribute('aria-label','Video platform');
  filter.add(new Option('All platforms',''));
  root.querySelector('.sp-tabs')?.after(filter);
  const list=root.querySelector('.sp-stories'),more=root.querySelector('.sp-more'),status=root.querySelector('.sp-note');
  function updatePlatforms(){
   if(embedded)return;
   const existing=new Set(Array.from(filter.options,option=>option.value));
   for(const row of data.items){
    if(row.kind==='Video'&&row.topic&&!existing.has(row.topic)){
     filter.add(new Option(row.topic,row.topic));
     existing.add(row.topic);
    }
   }
  }
  function append(){
   const visible=rows.filter(row=>!fingerprints(row).some(id=>rendered.has(id))).slice(0,pageSize);
   for(const row of visible)fingerprints(row).forEach(id=>rendered.add(id));
   if(visible.length){
    list.insertAdjacentHTML('beforeend',visible.map(story).join(''));
    watch(list);
    window.SageSocial?.mount(list);
   }
   const exhausted=rows.length===list.children.length;
   status.hidden=!exhausted;
   status.textContent=list.children.length?'You’re caught up.':'No unseen items in this section yet.';
   more.textContent=exhausted?'Check for updates':'Load more';
  }
  function getRows(){
   rows=unique(data.items,excluded).filter(row=>selected==='All'||(selected==='Shorts'?row.short===true:
    row.kind===selected&&(selected!=='Video'||!filter.value||row.topic===filter.value)));
  }
  function reset(){
   filter.hidden=selected!=='Video';
   for(const button of root.querySelectorAll('[data-kind]'))button.setAttribute('aria-pressed',String(button.dataset.kind===selected));
   if(activePlayer?.screen&&list.contains(activePlayer.screen))activePlayer.stop();
   list.replaceChildren();
   rendered.clear();
   getRows();
   append();
  }
  async function advance(manual=false){
   if(!root.isConnected||loading)return;
   if(rows.length>list.children.length){append();return}
   if(!manual&&Date.now()-data.at<refreshAfter)return;
   loading=true;
   more.disabled=true;
   try{
    const latest=await load();
    if(!root.isConnected)return;
    data={...latest,items:unique([...latest.items,...data.items])};
    updatePlatforms();
    getRows();
    append();
   }catch{
    status.hidden=false;
    status.textContent='Couldn’t check for new items. Try again.';
   }finally{loading=false;more.disabled=false}
  }
  if(window.IntersectionObserver){
   const nearEnd=new IntersectionObserver(entries=>{
    if(!root.isConnected){nearEnd.disconnect();return}
    if(entries.some(entry=>entry.isIntersecting))void advance();
   },{rootMargin:'450px 0px'});
   nearEnd.observe(more);
  }
  more.onclick=()=>void advance(true);
  filter.onchange=reset;
  root.querySelector('.sp-tabs')?.addEventListener('click',event=>{
   const kind=event.target.dataset.kind;
   if(kind&&kind!==selected){selected=kind;reset()}
  });
  list.onclick=play;
  updatePlatforms();
  reset();
 }
 window.addEventListener?.('message',e=>{
  if(e.origin!=='https://embed.bsky.app'||e.data?.id!=='sage')return;
  const height=Number(e.data.height);
  if(!Number.isFinite(height)||height<100||height>2400)return;
  for(const frame of document.querySelectorAll('.sage-pulse iframe.sp-sky')){
   if(e.source===frame.contentWindow)frame.style.height=Math.ceil(height)+'px';
  }
 });
 const visibleScreens=new Map(),observedScreens=new Set(),blockedAuto=new WeakSet();
 const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 let activePlayer;
 const videoObserver=window.IntersectionObserver&&new IntersectionObserver(entries=>{
  for(const {target,isIntersecting,intersectionRatio} of entries){
   if(isIntersecting&&intersectionRatio>=.25){
    visibleScreens.set(target,intersectionRatio);
   }else{
    visibleScreens.delete(target);
    blockedAuto.delete(target);
   }
  }
  watchVideos();
  chooseVideo();
 },{threshold:[.25,.6]});
 function watchVideos(root){
  if(!videoObserver)return;
  for(const screen of observedScreens){
   if(screen.isConnected)continue;
   videoObserver.unobserve(screen);
   visibleScreens.delete(screen);
   observedScreens.delete(screen);
  }
  for(const screen of root?.querySelectorAll('.sp-screen')||[]){
   if(observedScreens.has(screen))continue;
   observedScreens.add(screen);
   videoObserver.observe(screen);
  }
 }
 function chooseVideo(){
  if(document.hidden){activePlayer?.stop();return}
  if(document.fullscreenElement)return;
  if(activePlayer&&!visibleScreens.has(activePlayer.screen))activePlayer.stop();
  if(reducedMotion?.matches||window.navigator?.connection?.saveData||(activePlayer&&!activePlayer.automatic))return;
  const center=window.innerHeight/2;
  function distance(screen){
   const rect=screen.getBoundingClientRect();
   return Math.abs(rect.top+rect.height/2-center);
  }
  let next,best=Infinity;
  for(const [screen,ratio] of visibleScreens){
   if(ratio<.6||blockedAuto.has(screen))continue;
   const button=screen.querySelector('[data-autoplay]');
   if(!button)continue;
   const proximity=distance(screen);
   if(proximity<best){next=button;best=proximity}
  }
  if(!next||activePlayer?.screen===next.parentElement)return;
  if(activePlayer&&distance(activePlayer.screen)-best<70)return;
  startPlayer(next,true);
 }
 if(videoObserver&&window.requestAnimationFrame){
  let scrollFrame=0;
  window.addEventListener('scroll',()=>{
   if(scrollFrame)return;
   scrollFrame=window.requestAnimationFrame(()=>{
    scrollFrame=0;
    chooseVideo();
   });
  },{capture:true,passive:true});
 }
 document.addEventListener?.('visibilitychange',chooseVideo);
 document.addEventListener?.('fullscreenchange',chooseVideo);
 reducedMotion?.addEventListener?.('change',()=>{
  if(reducedMotion.matches&&activePlayer?.automatic)activePlayer.stop();
 });
 function play(e){
  const button=e.target.closest('[data-video]');
  if(button)startPlayer(button);
 }
 function startPlayer(button,automatic=false){
  const media=fosdemMedia(button.dataset.video,button.dataset.media);
  const audio=window.SageSound
  let source=media||player(button.dataset.video,automatic&&!audio?.enabled);
  if(audio&&source.startsWith('https://www.youtube-nocookie.com/'))source+='&enablejsapi=1&origin='+encodeURIComponent(location.origin)+(audio.enabled?'&mute=0':'');
  if(!source)return;
  activePlayer?.stop();
  const node=document.createElement(media?'video':'iframe');
  const label=button.getAttribute('aria-label');
  let detach,stopped=false;
  const stop=()=>{
   if(stopped)return;
   stopped=true;detach?.();
   if(media){
    node.pause();
    node.removeAttribute('src');
    node.load();
   }
   node.remove();
   button.hidden=false;
   if(activePlayer?.stop===stop)activePlayer=null;
  };
  activePlayer={screen:button.parentElement,automatic,stop};
  if(media){
   button.parentElement?.parentElement?.querySelector('.sp-player-status')?.remove();
   node.className='sp-native';
   node.controls=true;
   node.muted=automatic&&!audio?.enabled;
   node.defaultMuted=node.muted;
   node.playsInline=true;
   node.preload='metadata';
   node.setAttribute('aria-label',label);
   node.addEventListener('error',()=>{
    if(stopped)return;
    if(automatic)blockedAuto.add(button.parentElement);
    let status=button.parentElement.parentElement.querySelector('.sp-player-status');
    if(!status){
     status=document.createElement('p');
     status.className='sp-player-status';
     status.setAttribute('role','status');
     button.parentElement.after(status);
    }
    status.textContent='This recording couldn’t load. Try again or use Watch on FOSDEM.';
    stop();
   },{once:true});
  }else{
   node.title=label;
   node.referrerPolicy='strict-origin-when-cross-origin';
   node.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
   if(source.startsWith('https://embed.bsky.app/'))node.className='sp-sky';
  }
  if(audio)node.id='sage-pulse-player'
  node.src=source;
  button.hidden=true;
  button.after(node);
  detach=audio?.attach(node,button.parentElement);
  if(!automatic)node.focus();
  if(media&&audio)audio.start(node);else if(media)void node.play().catch(()=>{});
 }

 // Keep the original nodes (and drafts) intact, including when more posts load.
 const batches=new WeakMap();
 async function blend(list,{complete=false}={}){
  if(!list)return;
  let batch=batches.get(list);
  if(!batch){
   batch=load().then(({items})=>{
    const local=history();
    items=items.filter(x=>!fingerprints(x).some(k=>seen.has(k)||local.has(k)));
    const clips=items.filter(x=>x.kind==='Video');
    const reads=items.filter(x=>x.kind!=='Video');
    const result=[];
    while(clips.length||reads.length){
     if(clips.length)result.push(clips.shift());
     result.push(...reads.splice(0,1));
    }
    return result;
   });
   batches.set(list,batch);
  }
  let rows=[];
  try{rows=await batch}catch{
   batches.delete(list);
   if(!complete)return;
  }
  if(!list.isConnected||list.querySelector('[data-pulse-remainder]'))return;
  const posts=Array.from(list.children).filter(el=>el.matches('article.entry,.ed-item'));
  const sample=list.querySelector('.logic-sample');
  const anchors=posts.length?posts:complete&&sample?[sample]:[];
  const pulsePerPost=3;
  for(let index=0;index<Math.min(rows.length,anchors.length*pulsePerPost);index++){
   if(list.querySelector('[data-pulse-slot="'+index+'"]'))continue;
   const slot=document.createElement('section');
   slot.className='sage-pulse sp-inline';
   slot.dataset.pulseSlot=index;
   slot.hidden=list.dataset.editorialFiltered==='true';
   slot.innerHTML='<div class="sp-byline"><button type="button" data-action="feed" data-id="news">SAGE Pulse ↗</button><span>'+encode(rows[index].kind)+'</span></div>'+story(rows[index]);
   slot.onclick=play;
   anchors[Math.floor(index/pulsePerPost)].before(slot);
   watch(slot);
   window.SageSocial?.mount(slot);
  }
  if(complete){
   const omit=Array.from(list.querySelectorAll('[data-pulse-slot]')).flatMap(slot=>
    fingerprints(rows[Number(slot.dataset.pulseSlot)]));
   const remainder=document.createElement('section');
   remainder.className='sp-remainder';
   remainder.dataset.pulseRemainder='';
   remainder.hidden=list.dataset.editorialFiltered==='true';
   remainder.setAttribute('aria-label','More SAGE Pulse items');
   list.append(remainder);
   await mount(remainder,{embedded:true,omit});
  }
 }
 window.SagePulse={mount,blend};
 mount(document.querySelector('[data-pulse-preview]'));
})();
