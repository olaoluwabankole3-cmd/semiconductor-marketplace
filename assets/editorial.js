'use strict';
window.SageEditions=(()=>{
 const channels=['Intelligence','Academy','Engineering','Challenges','Discussions','Opportunities','Research','Founders','Marketplace','Industries','Gallery'];
 const audiences={All:'Everyone',Learn:'Learners',Design:'Designers',Verify:'Verification',Research:'Researchers',Source:'Clients',Hire:'Hiring teams'};
 const art={chip:'Circuit board',wafer:'Wafer inspection',engineering:'Design review',die:'Chip floorplan',fabrication:'Cleanroom',city:'City campus',xor:'XOR gate',and:'AND gate',wave:'Timing diagram'};
 const esc=x=>String(x??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
 const choices=(obj,current)=>Object.entries(obj).map(([key,label])=>'<option value="'+esc(key)+'" '+(key===current?'selected':'')+'>'+esc(label)+'</option>').join('');
 const opts=(rows,current)=>choices(Object.fromEntries(rows.map(k=>[k,k])),current);
 async function request(op,data={}){
  const r=await fetch('/api/'+(document.querySelector('#dashboard')?'founder':'member'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'editorial',op,...data}),cache:'no-store',priority:data.kind==='open'?'low':'auto'});
  const payload=await r.json();if(!r.ok)throw Error(payload.message||'Please retry.');
  return payload.result??payload.items;
 }
 function image(key){
  if(!Object.hasOwn(art,key))return '';
  if(['and','xor','wave'].includes(key)){
   const d=key==='wave'?'M20 48H70V18H120V48H170V18H220V48H270V18H320V48H380 M20 120H136V85H235V120H380':
   'M20 52H155 M20 108H155 M250 80H380 '+(key==='and'?'M150 26H199A54 54 0 0 1 199 134H150Z':'M124 26Q175 80 124 134 M138 26Q216 26 250 80Q216 134 138 134Q188 80 138 26Z');
   return '<svg role="img" aria-label="'+art[key]+'" class="ed-graphic" viewBox="0 0 400 160"><path stroke="#c3d9b2" stroke-width="3" fill="none" d="'+d+'"/></svg>';
  }
  return '<img class="ed-graphic" loading="lazy" alt="'+art[key]+'" src="/assets/'+key+'.webp">';
 }
 const descriptions={
   "Academy": "Byte holds three nearly identical cat photos. The storage warning offers to delete two. The owner deletes the calculator instead.",
   "Intelligence": "A car waits on a factory conveyor. Its missing chip is on a tiny delivery map, still one stop away on day five.",
   "Engineering": "Maya gets a test failure alone. Her colleague arrives and the test passes. He leaves and the same failure reappears.",
   "Industries": "An enthusiastic dust particle presents its CV at a chip cleanroom. Its stated strength is getting into places nobody wants it.",
   "Gallery": "An imagined silicon wafer rises above layered mountain ridges. A grid catches the light across its face. Thin contour lines echo the mountains.",
   "Marketplace": "A tiny sensor rests on an iceberg. Beneath the surface are pressure, salt, power and leak tests. The client then mentions a depth of 200 metres.",
   "Research": "A seedling casts the shadow of a city. The imaginary paper cautiously says it may improve performance. The headline declares silicon dead.",
   "Founders": "A founder walks a fashion runway wearing invoices for rent, tools, parts and rush delivery. The headline says the investors asked how much runway was left.",
   "Opportunities": "A baby in a hard hat reads a junior chip-design vacancy asking for 15 years of experience. The baby regrets wasting the first trimester.",
   "Challenges": "Three rows of chips labelled A to C and three columns numbered 1 to 3. Eight dots are top left. Which chip has its dot on the other side?",
   "Discussions": "Two colleagues spend forty minutes clarifying which way to move a chip layout block. The final diagram is a rectangle and a left arrow."
 };
 function launchMedia(s){
  if(!channels.includes(s.channel))return '';
  const base='/assets/launch/'+s.channel.toLowerCase(),url='https://sagenetwork.site'+base;
  if(s.source===url+'.mp4'&&!['Academy','Founders','Engineering'].includes(s.channel)){
   return '<video class="ed-film" controls playsinline preload="none" width="720" height="1280" aria-label="'+esc(s.title)+'" poster="'+base+'.jpg" src="'+base+'.mp4"><track kind="captions" src="'+base+'.vtt" srclang="en" label="English" default></video>';
  }
  if(s.source!==url+'.webp')return '';
  const still='<img class="ed-artwork" loading="lazy" alt="'+esc(descriptions[s.channel])+'" src="'+base+'.webp">';
  if(s.channel!=='Challenges')return still;
  return '<div class="ed-puzzle"><div class="ed-slides" tabindex="0" aria-label="Chip puzzle and solution">'+still+
   '<img class="ed-artwork" loading="lazy" alt="B3 has its dot in the upper right corner." src="'+base+'-answer.webp"></div>'+
   '<button type="button" data-slide="0">Puzzle</button> <button type="button" data-slide="1">Show answer</button></div>';
 }
 document.addEventListener('play',event=>{
  if(event.target.matches?.('.ed-film'))document.querySelectorAll('.ed-film').forEach(v=>{if(v!==event.target)v.pause()});
 },true);
 document.addEventListener('click',event=>{
  const button=event.target.closest('.ed-puzzle [data-slide]');
  if(button){
   const slides=button.parentElement.querySelector('.ed-slides');
   slides.scrollLeft=slides.clientWidth*Number(button.dataset.slide);
  }
 });
 function media(s){
  const path='/assets/academy/where-did-the-chips-go';
  if(s.channel!=='Academy'||s.source!=='https://sagenetwork.site'+path+'.mp4')return image(s.art);
  return '<video class="ed-film" aria-label="'+esc(s.title)+' (captioned)" controls playsinline preload="none" width="720" height="1280" poster="'+path+'.jpg" src="'+path+'.mp4">Use the source link to watch the film.</video>';
 }
 function card(row,interactive=true){
  const s=row.story,launch=launchMedia(s),button=(kind,label)=>'<button type="button" data-event="'+kind+'" aria-pressed="'+!!row.actions?.includes(kind)+'">'+label+'</button>';
  return '<article class="ed-card" data-paper="'+esc(row.id)+'"><div class="ed-by"><img alt="" src="/assets/symbol.svg"><strong>SAGE '+esc(s.channel)+'</strong><span>'+esc(s.featured?'Featured':audiences[s.audience])+'</span></div>'+
   '<h2>'+esc(s.title)+'</h2>'+(launch||media(s))+'<p>'+esc(s.body)+'</p>'+
   (s.answer?'<details><summary>Check your answer</summary><p>'+esc(s.answer)+'</p></details>':'')+
   (!launch&&s.channel==='Opportunities'?'<small>Programme guide · Check availability and eligibility with the provider.</small>':'')+
   (!launch&&s.channel==='Research'?'<small>Paper discussion · Check the linked version and publication status.</small>':'')+
   '<footer>'+(s.source&&/^https:\/\//.test(s.source)?'<a data-event="source" target="_blank" rel="noopener noreferrer" href="'+esc(s.source)+'">'+esc(new URL(s.source).hostname.replace(/^www\./,''))+' ↗</a>':'')+
   (interactive?button('like','Like')+button('save','Save'):'')+'</footer></article>';
 }
 function rank(rows,goal,skills=''){
  const profile=(skills+' '+goal).toLowerCase();
  const score=({story:s})=>Number(s.featured)*100+(s.audience===goal?5:s.audience==='All'?1:0)+(/uvm|verif|systemverilog/.test(profile)&&s.audience==='Verify'?6:0)+(/research/.test(profile)&&s.audience==='Research'?6:0);
  return [...rows].sort((a,b)=>score(b)-score(a));
 }
 // Native preload="none" still allows every poster and default caption track
 // to start immediately. Defer their URLs until the card approaches the viewport.
 function homeCard(row){
  const html=card(row);
  if(!window.IntersectionObserver)return html;
  return html.replaceAll(' poster="',' data-poster="')
   .replaceAll('<track kind="captions" src="','<track kind="captions" data-src="')
   .replace(/(<img class="ed-(?:graphic|artwork)" [^>]*?) src="/g,'$1 fetchpriority="low" data-src="');
 }
 let mediaObserver;
 function prepareMedia(root){
  mediaObserver?.disconnect();
  if(!window.IntersectionObserver)return;
  mediaObserver=new IntersectionObserver((entries,observer)=>{
   for(const {target,isIntersecting} of entries){
    if(!isIntersecting||!target.isConnected)continue;
    observer.unobserve(target);
    if(target.matches('img')){
     target.src=target.dataset.src;
     target.removeAttribute('data-src');
     continue;
    }
    target.poster=target.dataset.poster;
    target.removeAttribute('data-poster');
    for(const track of target.querySelectorAll('track[data-src]')){
     track.src=track.dataset.src;
     track.removeAttribute('data-src');
    }
   }
  },{rootMargin:'120px 0px'});
  root.querySelectorAll('video[data-poster],img[data-src]').forEach(el=>mediaObserver.observe(el));
 }
 function reader(root,rows,demo=false,community=[],latest=false){
  let channel='',saved=false,goal='',query='';
  const home=root.id==='ed-home';
  if(home)root.classList.remove('edition');
  const tools='<div class="ed-tools"><input aria-label="Search editions" type="search" placeholder="Find a story"><select aria-label="Reading interests">'+choices({'':'All interests',...audiences})+'</select><button type="button" aria-pressed="false" data-saved>Saved</button></div><div class="ed-tabs">'+['',...channels].map(k=>'<button type="button" data-channel="'+k+'">'+(k||'All posts')+'</button>').join('')+'</div><div class="ed-count" role="status"></div>';
  root.innerHTML=(home?'<details class="edition ed-options"><summary>Filter stories</summary>'+tools+'</details>':tools)+'<div class="ed-list"></div>';
  const $=s=>root.querySelector(s);
  const list=$('.ed-list');
  // Keep existing DOM nodes, including member comment drafts, while changing filters.
  list.innerHTML=rows.map(x=>home?'<div class="edition ed-item">'+homeCard(x)+'</div>':card(x)).join('');
  const items=Array.from(list.children);
  let post=0,other=0;
  for(const node of community){
   const member=node.matches('article.entry');
   let index=member?1+2*post++:3+4*other++;
   if(member&&latest){
    const date=Date.parse(node.dataset.posted);
    index=rows.filter(x=>Date.parse(x.release_at)>=date).length;
   }
   list.insertBefore(node,items[index]||null);
  }
  const empty=document.createElement('p');
  empty.textContent='No stories here yet. Try another filter.';
  list.append(empty);
  const render=()=>{
   const filtered=Boolean(channel||saved||goal||query);
   const active=rows.filter(x=>(!channel||x.story.channel===channel)&&(!saved||x.actions?.includes('save'))&&(!goal||x.story.audience===goal||goal!=='All'&&x.story.audience==='All')&&[x.story.title,x.story.body,x.story.channel].join(' ').toLowerCase().includes(query));
   root.querySelectorAll('[data-channel]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.channel===channel));
   $('.ed-count').textContent=active.length+' '+(active.length===1?'story':'stories')+(saved?' saved':'');
   if(home)$('.ed-options summary').textContent=filtered?'Filtered stories · '+active.length:'Filter stories';
   const show=new Set(active);
   items.forEach((el,i)=>{
    el.hidden=!show.has(rows[i]);
    if(el.hidden)el.querySelector('video')?.pause();
   });
   if(home){
    list.dataset.editorialFiltered=String(filtered);
    for(const el of list.children)if(el!==empty&&!el.classList.contains('ed-item'))el.hidden=filtered;
    const pages=root.closest('.timeline')?.querySelector('.inbox-pages');
    if(pages)pages.hidden=filtered;
   }
   empty.hidden=active.length>0;
  };
  $('input').oninput=e=>{query=e.target.value.toLowerCase().trim();render()};
  $('select').onchange=e=>{goal=e.target.value;render()};
  root.onclick=async e=>{
   const b=e.target.closest('button,a');if(!b)return;
   if(b.hasAttribute('data-channel')){channel=b.dataset.channel;render()}
   if(b.hasAttribute('data-saved')){saved=!saved;b.setAttribute('aria-pressed',saved);render()}
   const kind=b.dataset.event;if(!kind)return;
   const row=rows.find(x=>x.id===b.closest('[data-paper]').dataset.paper);
   const active=!row.actions?.includes(kind);if(kind!=='source')b.disabled=true;
   try{
    if(!demo)await request('event',{kind,id:row.id,active});
    if(kind==='source')return;
    row.actions=active?[...(row.actions||[]),kind]:row.actions.filter(x=>x!==kind);
    b.setAttribute('aria-pressed',active);if(saved&&kind==='save')render();
   }catch{$('.ed-count').textContent='Could not save. Please try again.'}finally{b.disabled=false}
  };
  render();
  if(home)prepareMedia(root);
  if(home&&!demo)window.SageSocial?.mount(list);
  if(!demo)observe(root);
 }
 let watcher;
 const pendingViews=new Map();
 // Start only on entering the reading area. A manual pause or unmute is
 // respected until the viewer scrolls away from the clip.
 let currentFilm=null;
 const inView=new Map();
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 function selectFilm(){
  let next=null,best=0;
  if(!document.hidden){
   for(const [video,ratio] of inView){
    if(video.isConnected&&ratio>=.6&&ratio>best){best=ratio;next=video}
   }
   if(!next&&currentFilm?.isConnected&&inView.get(currentFilm)>.25)next=currentFilm;
  }
  if(next===currentFilm)return;
  currentFilm?.pause();
  currentFilm=next;
  if(!next||!next.paused||next.ended||reduced?.matches||navigator.connection?.saveData)return;
  if(window.SageSound){window.SageSound.start(next);return}
  next.muted=true;
  next.play().catch(()=>{ /* Native controls remain available when autoplay is blocked. */ });
 }
 function stopFilms(){
  for(const video of inView.keys())video.pause();
  currentFilm=null;
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
   if(!currentFilm?.paused)stopFilms();
  }else selectFilm();
 });
 window.addEventListener('pagehide',stopFilms);
 function observe(root){
  watcher?.disconnect();
  for(const timer of pendingViews.values())clearTimeout(timer);
  pendingViews.clear();
  stopFilms();
  inView.clear();
  if(!window.IntersectionObserver)return;
  watcher=new IntersectionObserver((list,observer)=>{
   if(observer!==watcher)return;
   for(const x of list){
    if(x.target.matches('video')){
     if(!x.isIntersecting||x.intersectionRatio<=.25){
      inView.delete(x.target);
      x.target.pause();
     }else inView.set(x.target,x.intersectionRatio);
     continue;
    }
    const card=x.target;
    if(!x.isIntersecting||x.intersectionRatio<.2){
     clearTimeout(pendingViews.get(card));
     pendingViews.delete(card);
     continue;
    }
    // Skip fleeting impressions while scrolling or switching feeds.
    if(!pendingViews.has(card))pendingViews.set(card,setTimeout(()=>{
     pendingViews.delete(card);
     if(!card.isConnected||document.hidden||watcher!==observer)return;
     observer.unobserve(card);
     request('event',{kind:'open',id:card.dataset.paper}).catch(()=>{});
    },1000));
   }
   selectFilm();
  },{threshold:[0,.2,.25,.26,.6,.75,.9,1]});
  root.querySelectorAll('[data-paper],video.ed-film').forEach(x=>watcher.observe(x));
 }
 async function mount(root,profile,latest=false){
  try{
   const feed=await request('feed');
   if(!root.isConnected||!feed.length)return;
   const rows=latest?[...feed].sort((a,b)=>Date.parse(b.release_at)-Date.parse(a.release_at)):rank(feed,profile.goal,profile.skills);
   reader(root,rows,false,Array.from(root.parentElement.children).filter(el=>el!==root),latest);
   root.hidden=false;
   window.SageSocial?.focusEdition(root);
  }catch{
   if(root.isConnected&&root.classList.contains('edition')){
    root.hidden=false;root.textContent='Editorial feed unavailable.';
   }
  }
 }
 return {channels,audiences,art,esc,choices,opts,request,card,reader,mount,rank};
})();
