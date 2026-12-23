'use strict';
window.SageSocial=(()=>{
 const bindings=new WeakMap(),queue=new Set();
 let timer;
 const request=(op,params)=>api('engage',{op,...params});
 function paint(box,state){
  const data=bindings.get(box);
  data.state=state;
  for(const [op,label,count] of [['like',state.liked?'Liked':'Like',state.likes],['thread','Comment',state.comments],['repost',state.shared?'Reposted':'Repost',state.reposts]]){
   const b=box.querySelector('[data-social="'+op+'"]');
   b.querySelector('span').textContent=label+(count?' · '+count:'');
   if(op==='like')b.setAttribute('aria-pressed',String(state.liked));
   if(op==='repost')b.disabled=state.shared;
   if(op==='like')b.disabled=false;
  }
 }
 function publish(subject,state){
  for(const el of view.querySelectorAll('.story-social')){
   const data=bindings.get(el);
   if(data?.subject===subject){data.version++;paint(el,state)}
  }
 }
 async function flush(){
  const boxes=Array.from(queue).filter(b=>b.isConnected);
  queue.clear();
  for(let i=0;i<boxes.length;i+=60){
   const batch=boxes.slice(i,i+60).map(box=>({box,...bindings.get(box)}));
   try{
    const {counts}=await request('summary',{subjects:batch.map(x=>x.subject)});
    for(const {box,version,subject} of batch){
     if(box.isConnected&&bindings.get(box).version===version&&counts[subject])paint(box,counts[subject]);
    }
   }catch{
    for(const {box} of batch)if(box.isConnected&&!bindings.get(box).state)
     box.querySelector('.social-status').innerHTML='Counts unavailable. <button type="button" data-social="retry">Retry</button>';
   }
  }
 }
 function enqueue(box){
  queue.add(box);clearTimeout(timer);timer=setTimeout(flush,120);
 }
 function button(op,label,mark){
  return '<button type="button" data-social="'+op+'" '+(op==='like'?'disabled':'aria-expanded="false"')+'>'+icon(mark)+'<span>'+label+'</span></button>';
 }
 function mount(root){
  if(!root||!view.contains(root)||!me?.uid||tour)return;
  for(const card of root.querySelectorAll('.ed-card[data-paper],.sp-story,.story')){
   if(card.hasAttribute('data-link-only')||card.querySelector('.story-social'))continue;
   const id=card.dataset.paper;
   const href=card.querySelector('.sp-out,a[href]')?.href;
   if(!id&&!href)continue;
   const subject=id?'e:'+id:'p:'+href;
   const box=document.createElement('div');
   box.className='story-social';
   box.innerHTML='<div class="social-actions">'+button('like','Like','Like')+button('thread','Comment','Comment')+button('repost','Repost','Repost')+'</div><div class="social-status" role="status"></div><div class="social-panel" hidden></div>';
   bindings.set(box,{subject,version:0,mode:'',busy:false,drafts:{},offset:0});
   card.querySelector('[data-event=like]')?.remove();
   if(id){
    const save=card.querySelector('[data-event=save]');
    if(save){
     save.setAttribute('aria-label','Save story');
     save.innerHTML=icon('Saved');
     card.querySelector('.ed-by').append(save);
    }
    const footer=card.querySelector('footer');
    if(footer&&!footer.children.length)footer.remove();
   }
   card.append(box);
   box.addEventListener('click',e=>{
    const b=e.target.closest('[data-social]');
    if(!b)return;
    e.stopPropagation();void handle(box,b.dataset.social,b.dataset.key);
   });
   box.addEventListener('submit',e=>{
    e.preventDefault();e.stopPropagation();
    void handle(box,e.target.dataset.socialForm);
   });
   box.addEventListener('input',e=>{
    const d=bindings.get(box);
    if(e.target.tagName==='TEXTAREA')d.drafts[d.mode]=e.target.value;
   });
   enqueue(box);
  }
 }
 function showPanel(box,mode){
  const data=bindings.get(box),panel=box.querySelector('.social-panel');
  data.mode=mode;
  for(const b of box.querySelectorAll('[aria-expanded]'))b.setAttribute('aria-expanded',String(b.dataset.social===mode));
  panel.hidden=!mode;
  if(!mode){panel.replaceChildren();return}
  const sharing=mode==='repost';
  panel.innerHTML='<form data-social-form="'+(sharing?'share':'comment')+'"><label>'+(sharing?'Repost to the member feed':'Visible to SAGE members')+
   '<textarea maxlength="600" rows="2" '+(sharing?'':'required')+' placeholder="'+(sharing?'Add your thoughts (optional)':'Write a comment…')+'"></textarea></label>'+
   '<div><button type="button" data-social="close">Cancel</button><button type="submit">'+(sharing?'Confirm repost':'Post comment')+'</button></div></form><div class="social-thread"></div>';
  panel.querySelector('textarea').value=data.drafts[mode]||'';
 }
 function drawThread(box,comments){
  const d=bindings.get(box),thread=box.querySelector('.social-thread');
  const rows=comments.map(row=>'<div class="social-reply"><strong>'+esc(row.name)+'</strong><time>'+esc(stamp(row.created_at))+'</time><p>'+esc(row.body)+'</p>'+
   (row.removable?'<button type="button" data-social="remove" data-key="'+esc(row.id)+'">Remove</button>':'')+'</div>').join('');
  thread.innerHTML=(rows||'<p>Be the first to comment.</p>')+
   (d.offset?'<button type="button" data-social="newer">Newer</button>':'')+
   (d.offset+comments.length<d.state.comments?'<button type="button" data-social="older">Older</button>':'');
 }
 async function handle(box,action,id){
  const d=bindings.get(box),status=box.querySelector('.social-status');
  if(d.busy)return;
  status.textContent='';
  if(action==='retry'){enqueue(box);return}
  if(action==='close'||action===d.mode){showPanel(box,'');return}
  if(action==='repost'){showPanel(box,action);return}
  if(action==='remove'&&!confirm('Remove this comment?'))return;
  const params={subject:d.subject};
  let op=action;
  if(action==='like'){
   if(!d.state)return;
   op=d.state.liked?'unlike':'like';
  }else if(action==='thread'||action==='older'||action==='newer'){
   if(action==='thread')showPanel(box,'thread');
   op='thread';
   params.offset=action==='thread'?0:Math.max(0,d.offset+(action==='older'?15:-15));
  }else if(action==='share'||action==='comment'){
   params.message=box.querySelector('textarea').value.trim();
   if(action==='share')op='repost';
   else if(!params.message){status.textContent='Write a comment first.';return}
  }else if(action==='remove')params.id=id;
  d.busy=true;box.setAttribute('aria-busy','true');
  status.textContent=op==='thread'?'Loading comments…':'Saving…';
  const input=box.querySelector('textarea');
  if(input&&op!=='thread')input.readOnly=true;
  try{
   const result=await request(op,params);
   if(!box.isConnected)return;
   publish(d.subject,result.counts[d.subject]);
   status.textContent='';
   if(op==='repost'){
    delete d.drafts.repost;showPanel(box,'');
    status.innerHTML='Reposted. <button type="button" data-action="showPost" data-id="'+esc(result.entry)+'">View post →</button>';
   }
   if(result.comments){
    d.offset=params.offset||0;
    if(op==='comment'){delete d.drafts.thread;input.value=''}
    drawThread(box,result.comments);
   }
  }catch(err){status.textContent=err.message||'Please try again.'}
  finally{d.busy=false;box.removeAttribute('aria-busy');if(input)input.readOnly=false}
 }
 function focusEdition(root){
  const url=new URL(location.href),id=url.searchParams.get('edition');
  if(!id)return;
  const card=Array.from(root.querySelectorAll('[data-paper]')).find(el=>el.dataset.paper===id);
  url.searchParams.delete('edition');history.replaceState(history.state,'',url);
  if(card)card.scrollIntoView({block:'center'});else notice('This story is no longer available.');
 }
 return {mount,focusEdition};
})();
