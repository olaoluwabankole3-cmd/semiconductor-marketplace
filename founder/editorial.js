'use strict';
(()=>{
 const {request,esc,card,opts,choices,channels,art,audiences}=window.SageEditions;
 const host=document.getElementById('ed-office'),dash=document.getElementById('dashboard');
 const $=s=>host.querySelector(s);
 let items=[],filter='review',q='',selected,news=[],session=0;
 const names={draft:'Draft',review:'Review',approved:'Approved',scheduled:'Scheduled',published:'Published',rejected:'Rejected'};
 const status=x=>x.state==='release'?Date.parse(x.release_at)>Date.now()?'scheduled':'published':x.state;
 function clear(){session++;items=[];selected=null;news=[];host.open=false;$('#ed-desk').replaceChildren()}
 new MutationObserver(()=>{if(dash.hidden)clear()}).observe(dash,{attributes:true,attributeFilter:['hidden']});
 function list(){
  const rows=items.filter(x=>(!filter||status(x)===filter)&&(x.story.channel+' '+x.story.title).toLowerCase().includes(q));
  $('#ed-totals').textContent=rows.length+' of '+items.length+' posts';
  $('#ed-queue').innerHTML=rows.map(x=>'<button type="button" data-edit="'+esc(x.id)+'"><small>'+esc(x.story.channel)+' · '+names[status(x)]+'</small><b>'+esc(x.story.title)+'</b>'+(x.release_at?'<span>'+new Date(x.release_at).toLocaleString()+'</span>':'')+'</button>').join('')||'<p>No posts in this view.</p>';
 }
 function details(row={}){
  selected=row;const s=row.story||{},m=row.metrics||{};
  const date=row.release_at?new Date(row.release_at):null;
  const stamp=date?new Date(+date-date.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
  $('#ed-edit').innerHTML='<form id="ed-form"><h3>'+(row.id?names[status(row)]:'New story')+'</h3>'+
   '<div class="ed-tools"><label>Publication<select name="channel">'+opts(channels,s.channel)+'</select></label><label>Prioritise for<select name="audience">'+choices(audiences,s.audience)+'</select></label></div>'+
   '<label>Headline<input name="title" maxlength="140" required minlength="4" value="'+esc(s.title)+'"></label>'+
   '<label>Post<textarea name="body" rows="6" maxlength="2000" minlength="10" required>'+esc(s.body)+'</textarea></label>'+
   '<label>Source link<input name="source" type="url" maxlength="700" placeholder="https://" value="'+esc(s.source)+'"></label>'+
   '<label>Optional answer<textarea name="answer" maxlength="900">'+esc(s.answer)+'</textarea></label>'+
   '<div class="ed-tools"><label>Illustration<select name="art">'+choices({'':'None',...art},s.art)+'</select></label><label><input type="checkbox" name="featured" '+(s.featured?'checked':'')+'> Feature</label></div>'+
   '<label>Local release time · '+esc(Intl.DateTimeFormat().resolvedOptions().timeZone)+'<input type="datetime-local" name="date" value="'+stamp+'"></label>'+
   '<p>Only Publish now and Schedule make a post visible. Other actions withdraw any live version.</p>'+
   '<div class="ed-tools">'+Object.entries({draft:'Save draft',review:'Queue',approved:'Approve',rejected:'Reject',scheduled:'Schedule',published:'Publish now'}).map(([k,l])=>'<button value="'+k+'" type="submit">'+l+'</button>').join('')+'</div></form>'+
   '<p>Unique accounts · '+(m.open||0)+' viewed · '+(m.like||0)+' likes · '+(m.save||0)+' saved · '+(m.source||0)+' source visits. Excludes designated QA accounts.</p><div id="ed-proof"></div>';
  const form=$('#ed-form');
  const read=()=>{const {date,...story}=Object.fromEntries(new FormData(form));return {...story,featured:!!story.featured}};
  form.oninput=()=>{try{$('#ed-proof').innerHTML=card({story:read()},false)}catch{$('#ed-proof').textContent='Check the source URL.'}};
  form.oninput();
  form.onsubmit=async e=>{
   e.preventDefault();const mode=e.submitter?.value||'draft';
   const date=form.elements.date.value;
   if(mode==='scheduled'&&!(Date.parse(date)>Date.now()))return note('Choose a future time.');
   if(mode==='published'&&!confirm('Publish to SAGE members now?'))return;
   if(row.state==='release'&&!['scheduled','published'].includes(mode)&&!confirm('Withdraw this release?'))return;
   const epoch=session;
   try{
    form.querySelectorAll('button').forEach(x=>x.disabled=true);
    const r=await request('write',{id:row.id,revision:row.revision,story:read(),state:['scheduled','published'].includes(mode)?'release':mode,date:mode==='scheduled'?new Date(date).toISOString():null});
    if(epoch!==session)return;
    filter=mode;$('#ed-filter').value=filter;await load(r.id);note('Saved · '+names[mode]);
   }catch(error){note(error.message)}finally{form.querySelectorAll('button').forEach(x=>x.disabled=false)}
  };
 }
 const note=text=>{$('#ed-message')?.replaceChildren(text)};
 async function load(id){
  const epoch=session;
  try{
   const next=await request('queue');if(epoch!==session||dash.hidden)return;
   items=next;list();details(items.find(x=>x.id===id)||items.find(x=>status(x)===filter));
  }catch(e){note(e.message)}
 }
 host.ontoggle=()=>{
  if(!host.open||$('#ed-form'))return;
  $('#ed-desk').innerHTML='<div class="ed-tools"><button data-new>New post</button><button data-wire>Source inbox</button><button data-refresh>Refresh</button></div><div id="ed-message" role="status"></div><div id="ed-wire"></div><div class="ed-split"><div><select id="ed-filter" aria-label="Status">'+choices({'':'All statuses',...names},filter)+'</select><input id="ed-search" placeholder="Filter by title or channel" aria-label="Search queue"><p id="ed-totals"></p><div id="ed-queue"></div></div><div id="ed-edit"></div></div>';
  q='';$('#ed-filter').onchange=e=>{filter=e.target.value;list()};$('#ed-search').oninput=e=>{q=e.target.value.toLowerCase().trim();list()};
  load();
 };
 host.onclick=async e=>{
  const b=e.target.closest('button');if(!b||b.type==='submit'&&b.form)return;
  const k=b.dataset;
  if('refresh'in k)return load(selected?.id);
  if('new'in k||k.edit||'story'in k){
   details(k.edit?items.find(x=>x.id===k.edit):'story'in k?{story:{title:news[k.story].title.slice(0,140),source:news[k.story].url,channel:'Intelligence'}}:{});
   $('#ed-edit').scrollIntoView({block:'start'});return;
  }
  if('wire'in k){
   const epoch=session;note('Checking publishers…');
   try{
    const rows=await request('wire');if(epoch!==session)return;
    news=rows.filter(n=>!items.some(x=>x.story.source===n.url));
    note(news.length?'Review the source and write original commentary.':'No new headlines available. You can still add a source manually.');
    $('#ed-wire').innerHTML=news.map((n,i)=>'<button data-story="'+i+'">'+esc(n.source)+' · '+esc(n.title)+'</button>').join('');
   }catch(err){note(err.message)}
  }
 };
})();
