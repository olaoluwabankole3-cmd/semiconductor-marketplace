(() => {
 const labels=['All','News','Research','Video'];
 let cache,pending;
 const encode=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
 const date=s=>new Date(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
 async function load(){
  if(cache&&Date.now()-cache.at<900000)return cache;
  if(!pending)pending=fetch('/api/wire?pulse=1',{credentials:'omit',signal:AbortSignal.timeout(10000)})
   .then(async r=>{
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!data.items?.length)throw Error();
    cache={...data,at:Date.now()};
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
 function player(url){
  if(fedoraMirrors.has(url))url='https://www.youtube.com/watch?v='+fedoraMirrors.get(url);
  const yt=/^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url);
  if(yt)return 'https://www.youtube-nocookie.com/embed/'+yt[1]+'?autoplay=1&playsinline=1';
  const sky=/^https:\/\/bsky\.app\/profile\/(did:plc:[a-z2-7]{24})\/post\/([a-z2-7]{13})$/.exec(url);
  if(sky)return 'https://embed.bsky.app/embed/'+sky[1]+'/app.bsky.feed.post/'+sky[2]+'?colorMode=light&id=sage';
  // Other LinuxRocks uploads keep their original link until the host recovers.
  const peer=/^https:\/\/(video\.blender\.org)\/videos\/watch\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(url);
  if(peer)return 'https://'+peer[1]+'/videos/embed/'+peer[2]+'?p2p=0&autoplay=1';
  return '';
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
 const timers=new WeakMap();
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
  if(observer)for(const card of root.querySelectorAll('[data-fingerprint]'))observer.observe(card);
 }
 const fingerprints=x=>[key(x.url),key(x.title.toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu,''))];
 function story(x){
  const video=x.kind==='Video';
  const provider=fedoraMirrors.has(x.url)?'YouTube · Fedora Project':encode(x.topic);
  const href=encode(x.url);
  const link='href="'+href+'" target="_blank" rel="noopener noreferrer"';
  return '<div role="article" class="sp-story" data-fingerprint="'+fingerprints(x).join(" ")+'"><div class="sp-credit"><strong>'+encode(x.source)+'</strong><span>'+encode(x.topic)+' · '+date(x.date)+'</span></div>'+
   '<h3><a '+link+'>'+encode(x.title)+'</a></h3>'+
   (video&&player(x.url)?'<div class="sp-screen"><button type="button" data-video="'+href+'" aria-label="Open player for '+encode(x.title)+' via '+provider+'"><span>▶</span> '+(x.topic==='Bluesky'?'View video post':'Play via '+provider)+'</button></div>':'')+
   '<a class="sp-out" '+link+'>'+(video?(player(x.url)?'Open on ':'▶ Watch on ')+encode(x.topic):x.topic==='Preprint'?'Read preprint':x.kind==='Research'?'Explore research':'Read article')+' ↗</a></div>';
 }
 async function mount(root){
  if(!root)return;
  root.classList.add('sage-pulse');
  root.innerHTML='<p role="status">Checking publishers…</p>';
  let data;
  try{data=await load()}catch{
   root.innerHTML='<p role="status">Pulse is temporarily unavailable.</p><button type="button">Try again</button>';
   root.querySelector('button').onclick=()=>mount(root);
   return;
  }
  if(!root.isConnected)return;
  let selected='All',limit=12;
  root.innerHTML='<div class="sp-head"><h2>SAGE <em>Pulse</em></h2>'+
   '<span>Checked '+new Date(data.checked).toLocaleString([],{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'})+'</span>'+'</div>'+
   '<div class="sp-tabs">'+labels.map(k=>'<button type="button" data-kind="'+k+'">'+k+'</button>').join('')+'</div>'+
   '<div class="sp-stories"></div><button type="button" class="sp-more">Show more ↓</button>'+
   (data.unavailable?.length?'<p class="sp-note">Some sources couldn’t refresh. Previously checked stories may appear.</p>':'');
  const filter=document.createElement('select');
  filter.className='sp-platform';
  filter.setAttribute('aria-label','Video platform');
  filter.add(new Option('All platforms',''));
  for(const name of new Set(data.items.filter(x=>x.kind==='Video').map(x=>x.topic)))filter.add(new Option(name,name));
  root.querySelector('.sp-tabs').after(filter);
  filter.onchange=()=>{limit=12;paint()};
  const list=root.querySelector('.sp-stories'),more=root.querySelector('.sp-more');
  function paint(start=0){
   filter.hidden=selected!=='Video';
   const rows=data.items.filter(x=>selected==='All'||(x.kind===selected&&(filter.hidden||!filter.value||x.topic===filter.value)));
   for(const b of root.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===selected));
   if(!start)list.replaceChildren();
   list.insertAdjacentHTML('beforeend',rows.slice(start,limit).map(story).join('')||'<p>No fresh items in this section yet.</p>');
   watch(list);
   window.SageSocial?.mount(list);
   more.hidden=limit>=rows.length;
  }
  more.onclick=()=>{limit+=12;paint(limit-12)};
  root.querySelector('.sp-tabs')?.addEventListener('click',e=>{
   if(e.target.dataset.kind){selected=e.target.dataset.kind;limit=12;paint()}
  });
  list.onclick=play;
  paint();
 }
 window.addEventListener?.('message',e=>{
  if(e.origin!=='https://embed.bsky.app'||e.data?.id!=='sage')return;
  const height=Number(e.data.height);
  if(!Number.isFinite(height)||height<100||height>2400)return;
  for(const frame of document.querySelectorAll('.sage-pulse iframe.sp-sky')){
   if(e.source===frame.contentWindow)frame.style.height=Math.ceil(height)+'px';
  }
 });
 function play(e){
   const button=e.target.closest('[data-video]');
   if(!button||!player(button.dataset.video))return;
   for(const player of document.querySelectorAll('.sage-pulse iframe')){
    player.previousElementSibling.hidden=false;
    player.remove();
   }
   const frame=document.createElement('iframe');
   frame.title=button.getAttribute('aria-label');
   frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
   frame.src=player(button.dataset.video);
   if(frame.src.startsWith('https://embed.bsky.app/'))frame.className='sp-sky';
   button.hidden=true;
   button.after(frame);
   frame.focus();
   if(window.IntersectionObserver){
    const watch=new IntersectionObserver(entries=>{
     if(entries.some(entry=>entry.isIntersecting)||document.fullscreenElement)return;
     watch.disconnect();
     frame.remove();
     button.hidden=false;
    });
    watch.observe(frame);
   }
  };

 // Keep the original nodes (and drafts) intact, including when more posts load.
 const batches=new WeakMap();
 async function blend(list){
  if(!list)return;
  list.dataset.pulseBlend="true";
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
  let rows;
  try{rows=await batch}catch{batches.delete(list);return}
  if(!list.isConnected)return;
  const posts=Array.from(list.children).filter(el=>el.matches('article.entry,.ed-item'));
  const anchors=posts.filter((_,i)=>i%3===1);
  if(!anchors.length)anchors.push(posts[0]||list.querySelector('.logic-sample')||list.firstElementChild);
  anchors.forEach((anchor,index)=>{
   if(!anchor||!rows[index]||list.querySelector('[data-pulse-slot="'+index+'"]'))return;
   const slot=document.createElement('section');
   slot.className='sage-pulse sp-inline';
   slot.dataset.pulseSlot=index;
   slot.hidden=Boolean(list.querySelector('.ed-item[hidden]'));
   slot.innerHTML='<div class="sp-byline"><button type="button" data-action="feed" data-id="news">SAGE Pulse ↗</button><span>'+encode(rows[index].kind)+'</span></div>'+story(rows[index]);
   slot.onclick=play;
   anchor.after(slot);
   watch(slot);
   window.SageSocial?.mount(slot);
  });
 }
 window.SagePulse={mount,blend};
 mount(document.querySelector('[data-pulse-preview]'));
})();
