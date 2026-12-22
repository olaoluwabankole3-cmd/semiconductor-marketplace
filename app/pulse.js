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
   '<span>Checked '+new Date(data.checked).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})+'</span>'+'</div>'+
   '<div class="sp-tabs">'+labels.map(k=>'<button type="button" data-kind="'+k+'">'+k+'</button>').join('')+'</div>'+
   '<div class="sp-stories"></div><button type="button" class="sp-more">Show more ↓</button>'+
   (data.unavailable?.length?'<p class="sp-note">Some sources couldn’t refresh. Previously checked stories may appear.</p>':'');
  const list=root.querySelector('.sp-stories'),more=root.querySelector('.sp-more');
  function paint(start=0){
   const rows=data.items.filter(x=>selected==='All'||x.kind===selected);
   for(const b of root.querySelectorAll('[data-kind]'))b.setAttribute('aria-pressed',String(b.dataset.kind===selected));
   if(!start)list.replaceChildren();
   list.insertAdjacentHTML('beforeend',rows.slice(start,limit).map(story).join('')||'<p>No fresh items in this section yet.</p>');
   more.hidden=limit>=rows.length;
  }
  more.onclick=()=>{limit+=12;paint(limit-12)};
  root.querySelector('.sp-tabs')?.addEventListener('click',e=>{
   if(e.target.dataset.kind){selected=e.target.dataset.kind;limit=12;paint()}
  });
  list.onclick=play;
  paint();
 }
 function play(e){
   const button=e.target.closest('[data-video]');
   if(!button||!/^[\w-]{11}$/.test(button.dataset.video))return;
   for(const player of document.querySelectorAll('.sage-pulse iframe')){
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
    const clips=items.filter(x=>x.kind==='Video');
    const reads=items.filter(x=>x.kind!=='Video');
    const result=[];
    while(clips.length||reads.length){
     if(clips.length)result.push(clips.shift());
     result.push(...reads.splice(0,2));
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
   slot.onclick=e=>{
    if(e.target.closest('[data-action]')&&list.hasAttribute('data-home-preview'))location.href='/app/pulse';
    else play(e);
   };
   anchor.after(slot);
  });
 }
 window.SagePulse={mount,blend};
 mount(document.querySelector('[data-pulse-preview]'));
 blend(document.querySelector('[data-home-preview]'));
})();
