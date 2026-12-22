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
 function story(x){
  const video=x.kind==='Video';
  const href=encode(x.url);
  const link='href="'+href+'" target="_blank" rel="noopener noreferrer"';
  return '<div role="article" class="sp-story"><div class="sp-credit"><strong>'+encode(x.source)+'</strong><span>'+encode(x.topic)+' · '+date(x.date)+'</span></div>'+
   '<h3><a '+link+'>'+encode(x.title)+'</a></h3>'+
   (video?'<div class="sp-screen"><button type="button" data-video="'+href.slice(-11)+'" aria-label="Play '+encode(x.title)+' via YouTube"><span>▶</span> Play via YouTube</button></div>':'')+
   '<a class="sp-out" '+link+'>'+(video?'Open on YouTube':x.topic==='Preprint'?'Read preprint':x.kind==='Research'?'Explore research':'Read article')+' ↗</a></div>';
 }
 async function mount(root,compact=false){
  if(!root)return;
  root.classList.add('sage-pulse');
  root.innerHTML='<p role="status">Checking publishers…</p>';
  let data;
  try{data=await load()}catch{
   root.innerHTML='<p role="status">Pulse is temporarily unavailable.</p><button type="button">Try again</button>';
   root.querySelector('button').onclick=()=>mount(root,compact);
   return;
  }
  if(!root.isConnected)return;
  let selected='All',limit=compact?3:12;
  const full=!compact;
  root.innerHTML='<div class="sp-head"><h2>SAGE <em>Pulse</em></h2>'+
   (compact?'<button type="button" data-action="feed" data-id="news">See all →</button>':'<span>Checked '+new Date(data.checked).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'</span>')+'</div>'+
   (full?'<div class="sp-tabs">'+labels.map(k=>'<button type="button" data-kind="'+k+'">'+k+'</button>').join('')+'</div>':'')+
   '<div class="sp-stories"></div><button type="button" class="sp-more">Show more ↓</button>'+
   (full&&data.unavailable?.length?'<p class="sp-note">Some sources couldn’t refresh. Previously checked stories may appear.</p>':'');
  const list=root.querySelector('.sp-stories'),more=root.querySelector('.sp-more');
  function paint(start=0){
   const rows=data.items.filter(x=>selected==='All'||x.kind===selected);
   for(const b of root.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===selected));
   if(!start)list.replaceChildren();
   list.insertAdjacentHTML('beforeend',rows.slice(start,limit).map(story).join('')||'<p>No fresh items in this section yet.</p>');
   more.hidden=compact||limit>=rows.length;
  }
  more.onclick=()=>{limit+=12;paint(limit-12)};
  root.querySelector('.sp-tabs')?.addEventListener('click',e=>{
   if(e.target.dataset.kind){selected=e.target.dataset.kind;limit=12;paint()}
  });
  list.onclick=e=>{
   const button=e.target.closest('[data-video]');
   if(!button||!/^[\w-]{11}$/.test(button.dataset.video))return;
   for(const player of list.querySelectorAll('iframe')){
    player.previousElementSibling.hidden=false;
    player.remove();
   }
   const frame=document.createElement('iframe');
   frame.title=button.getAttribute('aria-label');
   frame.referrerPolicy='strict-origin-when-cross-origin';
   frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
   frame.src='https://www.youtube-nocookie.com/embed/'+button.dataset.video+'?autoplay=1&playsinline=1';
   button.hidden=true;
   button.after(frame);
   frame.focus();
  };
  paint();
 }
 window.SagePulse={mount};
 mount(document.querySelector('[data-pulse-preview]'));
})();
