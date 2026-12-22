'use strict';
window.SageEditions=(()=>{
 const channels=['Intelligence','Academy','Engineering','Challenges','Discussions','Opportunities','Research','Founders'];
 const audiences={All:'Everyone',Learn:'Learners',Design:'Designers',Verify:'Verification',Research:'Researchers',Source:'Clients',Hire:'Hiring teams'};
 const art={chip:'Circuit board',wafer:'Wafer inspection',engineering:'Design review',die:'Chip floorplan',fabrication:'Cleanroom',city:'City campus',xor:'XOR gate',and:'AND gate',wave:'Timing diagram'};
 const esc=x=>String(x??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
 const choices=(obj,current)=>Object.entries(obj).map(([key,label])=>'<option value="'+esc(key)+'" '+(key===current?'selected':'')+'>'+esc(label)+'</option>').join('');
 const opts=(rows,current)=>choices(Object.fromEntries(rows.map(k=>[k,k])),current);
 async function request(op,data={}){
  const r=await fetch('/api/'+(document.querySelector('#dashboard')?'founder':'member'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'editorial',op,...data}),cache:'no-store'});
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
 function media(s){
  const path='/assets/academy/where-did-the-chips-go';
  if(s.channel!=='Academy'||s.source!=='https://sagenetwork.site'+path+'.mp4')return image(s.art);
  return '<video class="ed-film" aria-label="'+esc(s.title)+' (captioned)" controls playsinline preload="none" width="720" height="1280" poster="'+path+'.jpg" src="'+path+'.mp4">Use the source link to watch the film.</video>';
 }
 function card(row,interactive=true){
  const s=row.story,button=(kind,label)=>'<button type="button" data-event="'+kind+'" aria-pressed="'+!!row.actions?.includes(kind)+'">'+label+'</button>';
  return '<article class="ed-card" data-paper="'+esc(row.id)+'"><div class="ed-by"><img alt="" src="/assets/symbol.svg"><strong>SAGE '+esc(s.channel)+'</strong><span>'+esc(s.featured?'Featured':audiences[s.audience])+'</span></div>'+
   '<h2>'+esc(s.title)+'</h2>'+media(s)+'<p>'+esc(s.body)+'</p>'+
   (s.answer?'<details><summary>Check your answer</summary><p>'+esc(s.answer)+'</p></details>':'')+
   (s.channel==='Opportunities'?'<small>Programme guide · Check availability and eligibility with the provider.</small>':'')+
   (s.channel==='Research'?'<small>Paper discussion · Check the linked version and publication status.</small>':'')+
   '<footer>'+(s.source&&/^https:\/\//.test(s.source)?'<a data-event="source" target="_blank" rel="noopener noreferrer" href="'+esc(s.source)+'">'+esc(new URL(s.source).hostname.replace(/^www\./,''))+' ↗</a>':'')+
   (interactive?button('like','Like')+button('save','Save'):'')+'</footer></article>';
 }
 function rank(rows,goal,skills=''){
  const profile=(skills+' '+goal).toLowerCase();
  const score=({story:s})=>Number(s.featured)*100+(s.audience===goal?5:s.audience==='All'?1:0)+(/uvm|verif|systemverilog/.test(profile)&&s.audience==='Verify'?6:0)+(/research/.test(profile)&&s.audience==='Research'?6:0);
  return [...rows].sort((a,b)=>score(b)-score(a));
 }
 function reader(root,rows,demo=false){
  let channel='',saved=false,limit=6,goal='',query='';
  root.innerHTML='<div class="ed-tools"><input aria-label="Search editions" type="search" placeholder="Find a story"><select aria-label="Reading interests">'+choices({'':'All interests',...audiences})+'</select><button type="button" aria-pressed="false" data-saved>Saved</button></div><div class="ed-tabs">'+['',...channels].map(k=>'<button type="button" data-channel="'+k+'">'+(k||'All posts')+'</button>').join('')+'</div><div class="ed-count" role="status"></div><div class="ed-list"></div><button type="button" data-more>More stories ↓</button>';
  const $=s=>root.querySelector(s);
  const render=()=>{
   const active=rows.filter(x=>(!channel||x.story.channel===channel)&&(!saved||x.actions?.includes('save'))&&(!goal||x.story.audience===goal||goal!=='All'&&x.story.audience==='All')&&[x.story.title,x.story.body,x.story.channel].join(' ').toLowerCase().includes(query));
   root.querySelectorAll('[data-channel]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.channel===channel));
   $('.ed-count').textContent=active.length+' '+(active.length===1?'story':'stories')+(saved?' saved':'');
   $('.ed-list').innerHTML=active.slice(0,limit).map(x=>card(x)).join('')||'<p>No stories here yet. Try another filter.</p>';
   $('[data-more]').hidden=active.length<=limit;
   if(!demo)observe(root);
  };
  $('input').oninput=e=>{query=e.target.value.toLowerCase().trim();limit=6;render()};
  $('select').onchange=e=>{goal=e.target.value;limit=6;render()};
  root.onclick=async e=>{
   const b=e.target.closest('button,a');if(!b)return;
   if(b.hasAttribute('data-channel')){channel=b.dataset.channel;limit=6;render()}
   if(b.hasAttribute('data-saved')){saved=!saved;b.setAttribute('aria-pressed',saved);render()}
   if(b.hasAttribute('data-more')){limit+=6;render()}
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
 }
 let watcher;
 function observe(root){
  watcher?.disconnect();if(!window.IntersectionObserver)return;
  watcher=new IntersectionObserver(list=>list.forEach(x=>{
   if(!x.isIntersecting)return;watcher.unobserve(x.target);
   request('event',{kind:'open',id:x.target.dataset.paper}).catch(()=>{});
  }),{threshold:.35});
  root.querySelectorAll('[data-paper]').forEach(x=>watcher.observe(x));
 }
 async function mount(root,profile){
  try{
   const rows=rank(await request('feed'),profile.goal,profile.skills);
   if(!root.isConnected||!rows.length)return;
   root.hidden=false;
   root.innerHTML='<div class="ed-lead"></div><details><summary>Browse all SAGE stories</summary><div class="ed-archive"></div></details>';
   const lead=root.querySelector('.ed-lead'),archive=root.querySelector('.ed-archive');
   reader(lead,rows.slice(0,1));
   root.querySelector(':scope > details').ontoggle=e=>{
    root.querySelectorAll('video.ed-film').forEach(video=>video.pause());
    lead.hidden=e.currentTarget.open;
    if(lead.hidden)reader(archive,rows);else{archive.innerHTML='';reader(lead,rows.slice(0,1))}
   };
  }catch{if(root.isConnected)root.innerHTML='<p>Editorial feed unavailable.</p>'}
 }
 return {channels,audiences,art,esc,choices,opts,request,card,reader,mount,rank};
})();
