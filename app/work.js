'use strict';
const $=s=>document.querySelector(s), view=$('#view'), nav=$('nav'), account=$('#account'), modal=$('dialog');
const sections={
 Home:'Recent activity across the semiconductor community.',
 Network:'Find engineers, educators and potential collaborators.',
 Marketplace:'Explore design briefs, reusable IP and engineering services.',
 Academy:'Browse learning resources and courses shared by members.',
 Careers:'Discover roles in chip design, verification and manufacturing.',
 Industry:'Find fabrication, packaging, testing and supply partners.',
 Inbox:'Private responses to your listings and proposals you sent.',
 Profile:'Your professional identity and technical portfolio.'
};
const options={Marketplace:['Request','Service','IP'],Profile:['Portfolio'],Academy:['Academy'],Industry:['Industry'],Careers:['Careers']};
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const btn=(action,label,id='',cls='')=>`<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}">${esc(label)}</button>`;
const field=(name,label,max,min=0,value='',type='text')=> {
 const attrs=`name="${name}" maxlength="${max}" minlength="${min}" ${min?'required':''}`;
 return `<label>${label}${type==='area'?`<textarea ${attrs}>${esc(value)}</textarea>`:`<input ${attrs} type="${type}" value="${esc(value)}">`}</label>`;
};
const form=(action,body,label,id='')=>`<form data-action="${action}" data-id="${esc(id)}">${body}<button class="primary">${label}</button></form>`;
let me,section='Home',offset=0,person,busy=false;
const notice=s=>$(modal.open?'[role=alert]':'#status').textContent=s;
async function api(action,data={}){
 const r=await fetch('/api/member',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data}),cache:'no-store'});
 const body=await r.json();
 if(!r.ok){
   if(r.status===401&&action!=='login')gate();
   throw Error(body.message||'Please try again.');
 }
 return body;
}
function gate(activate=false){
 modal.close();$('#editor').innerHTML='';filters={};me=null;person=null;account.innerHTML=nav.innerHTML='';section='Home';offset=0;
 view.innerHTML=`<div class="gate"><div class="art"><small>FuseIn / Member workspace</small><h1>One industry.<br>Infinite possibilities.</h1><p>Explore design opportunities, share your work and meet the people behind the silicon.</p></div>
 <div><small>Private preview</small><h2>${activate?'Activate invitation':'Welcome back'}</h2>
 <p>${activate?'Use your invited email and a new password of at least 12 characters.':'Sign in with your confirmed member account.'}</p>
 ${form(activate?'activate':'login',field('email','Email',254,3,'','email')+field('password','Password',256,activate?12:1,'','password'),activate?'Confirm by email':'Sign in →')}
 ${activate?btn('gate','Back to sign in'):btn('activateView','Activate an invitation')}</div></div>`;
 $('input[type=password]').autocomplete=activate?'new-password':'current-password';
}
function profileEditor(p={}){
 return `<small>Network / Member profile</small><h2>${p.name?'Edit profile':'Introduce yourself'}</h2><p>Other invited members can see these details. Keep confidential project information private.</p>`+
 form('profile',field('name','Display name',80,2,p.name)+field('headline','Professional headline',120,3,p.headline)+field('skills','Skills and tools',240,2,p.skills)+field('bio','About you (optional)',800,0,p.bio,'area'),'Save profile');
}
function openEditor(html){
 $('#editor').innerHTML=html;$('[role=alert]').textContent='';if(!modal.open)modal.showModal();
}
function firstSteps(){
 return `<article><small>Get started</small><h3>Share your first project</h3>
 <p>Add a project to your technical portfolio or post a design brief to find a collaborator.</p>
 <div class="start">${btn('quick','Add project +','Profile','primary')}${btn('quick','Post a design brief','Marketplace')}${btn('tab','Meet members →','Network')}</div></article>`;
}
let filters={},page=0;
function searchBar(){
 if(section==='Inbox')return btn('tab','Refresh inbox','Inbox');
 if(section==='Profile')return '';
 const network=section==='Network';
 const market=section==='Marketplace';
 return `<form data-action="search" class="filters" role="search">
 <input name="search" type="search" aria-label="Search ${section}" maxlength="64" value="${esc(filters.search)}" placeholder="${network?'Name, expertise or tool':market?'Search briefs, IP and services':'Search titles and descriptions'}">
 ${market?`<select name="category" aria-label="Listing type"><option value="">All types</option>${['Request','Service','IP'].map((v,i)=>`<option value="${v}" ${filters.category===v?'selected':''}>${['Design briefs','Services','IP'][i]}</option>`).join('')}</select>`:''}
 ${network?'':`<label><input type="checkbox" name="mine" ${filters.mine?'checked':''}>My listings</label>`}
 <button class="primary">Search</button>${filters.search||filters.category||filters.mine?btn('tab','Clear',section):''}</form>`;
}
const stamp=date=>new Date(date).toLocaleString(undefined,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
function conversation(r){
 const sent=r.sender===me.uid,latest=r.replies?.[0];
 const name=sent?r.entries.profiles.name:r.profiles.name;
 return `<article><small>${esc(stamp(r.activity_at))}</small><h3>${esc(r.entries.title)}</h3>
 ${btn('person',name,sent?r.entries.owner:r.sender)}
 <p class="excerpt">${(latest?.author||r.sender)===me.uid?'You · ':''}${esc(latest?.body||r.message)}</p>
 <footer>${btn('thread','Open conversation →',r.id)}${sent?btn('withdraw','Withdraw',r.id):''}</footer></article>`;
}
async function thread(id,offset=0){
 const {proposal:p,rows,more}=await api('thread',{id,offset});
 page=offset;
 const bubble=(author,text,date)=>`<div class="bubble ${author===me.uid?'mine':''}"><strong>${esc(author===me.uid?'You':author===p.sender?p.profiles.name:p.entries.profiles.name)}</strong>
 <p>${esc(text)}</p><time>${esc(stamp(date))}</time></div>`;
 openEditor(`<small>Private conversation</small><h3>${esc(p.entries.title)}</h3>
 <div class="row">${more?btn('older','← Older',id):''}${offset?btn('newer','Newer →',id):btn('refreshThread','Refresh',id)}</div>
 <div class="messages">${more?'':bubble(p.sender,p.message,p.created_at)}${rows.map(r=>bubble(r.author,r.body,r.created_at)).join('')}</div>
 ${form('message',field('message','Reply',1200,1,'','area'),'Send reply',id)}`);
 const list=$('.messages');
 list.scrollTop=list.scrollHeight;
}


function card(r){
 if(section==='Network')return `<article><small>${esc(r.skills)}</small><h3>${esc(r.name)}</h3><p>${esc(r.headline)}</p><footer>${btn('person','View profile →',r.id)}</footer></article>`;
 if(section==='Inbox')return conversation(r);
 const own=r.owner===me.uid;
 const link=r.link.startsWith('https://')?`<a target="_blank" rel="noopener noreferrer" href="${esc(r.link)}">Open resource ↗</a>`:'';
 return `<article><small>${esc(r.kind)} ${r.closed?' · Closed':''}</small><h3>${esc(r.title)}</h3>${btn('person',r.profiles.name,r.owner)}<p>${esc(r.details)}</p>${link}<footer>${own?btn(r.closed?'reopen':'close',r.closed?'Reopen':'Close',r.id)+btn('remove','Delete',r.id):r.kind!=='Portfolio'&&!r.closed?btn('respond',r.kind==='Request'?'Send proposal →':'Contact author →',r.id):''}</footer></article>`;
}
async function render(){
 const profile=section==='Profile', owner=profile?(person||me.uid):null;
 const p=profile?(person?(await api('person',{id:person})).profile:me.profile):null;
 const {rows,more}=await api('browse',{view:profile?'Portfolio':section,offset,owner,...filters});
 nav.innerHTML=Object.keys(sections).map(k=>btn('tab',k,k,k===section?'active':'')).join('');
 const action=profile?(owner===me.uid?btn('edit','Edit profile')+btn('create','Add project +','','primary'):''):options[section]?btn('create',({Marketplace:'Create listing',Academy:'Share resource',Careers:'Post role',Industry:'List supplier'})[section]+' +','','primary'):'';
 const title=p?p.name:section==='Home'?'Hello, '+me.profile.name:section;
 view.innerHTML=`<div class="hero"><small>FuseIn / ${section}</small><h1>${esc(title)}</h1><p>${esc(p?p.headline:sections[section])}</p>${action}</div>
 ${p?`<article><small>Skills & tools</small><h3>${esc(p.skills)}</h3><p>${esc(p.bio)}</p></article><h2>Technical portfolio</h2>`:''}
 ${searchBar()}
 <div class="grid">${rows.map(card).join('')||(filters.search||filters.mine||filters.category?'<article><h3>No matching results</h3><p>Clear the filters or try another keyword.</p></article>':section==='Home'&&!offset?firstSteps():'')||`<article><h3>${section==='Inbox'?'No messages yet':section==='Network'?'No more profiles':'Nothing published here yet'}</h3><p>${section==='Inbox'?'Your proposals and replies will appear here.':'Check back as members share their work.'}</p></article>`}</div>
 <div class="row">${offset?btn('prev','← Previous'):''}${more?btn('next','Next →'):''}</div>`;
 window.scrollTo(0,0);
}
async function start(){
 me=await api('state');
 account.innerHTML=(me.admin?'<a href="/founder/">Founder dashboard</a>':'')+btn('logout','Sign out');
 if(!me.profile){view.innerHTML='<div class="panel">'+profileEditor()+'</div>';return;}
 await render();
}
async function act(action,id,data){
 switch(action){
 case 'activateView':return gate(true);
 case 'gate':return gate();
 case 'login':await api(action,data);return start();
 case 'activate':{const r=await api(action,data);gate();return notice(r.message);}
 case 'logout':try{await api(action);}finally{gate();}return;
 case 'edit':return openEditor(profileEditor(me.profile));
 case 'create':return openEditor(`<small>${section}</small><h2>Share with members</h2><p>Use only nonconfidential details and public HTTPS links you have permission to share.</p>`+
 form('publish',`<label>Type<select name="kind">${options[section].map(k=>`<option>${k}</option>`).join('')}</select></label>`+field('title','Title',120,4)+field('details','Details (10 characters minimum)',1600,10,'','area')+field('link','Resource or application link (optional)',500,0,'','url'),'Publish'));
 case 'respond':return openEditor('<h2>Private response</h2><p>Only you and the author can read this. Continue the conversation in your inbox.</p>'+form('reply',field('message','Message (10 characters minimum)',1200,10,'','area'),'Send privately',id));
 case 'search':filters={search:data.search.trim(),mine:data.mine==='on',category:data.category||''};offset=0;break;
 case 'thread':return thread(id);
 case 'older':case 'newer':case 'refreshThread':
   if($('#editor textarea').value.trim()&&!confirm('Discard your unsent reply?'))return;
   return thread(id,action==='older'?page+20:action==='newer'?Math.max(0,page-20):0);
 case 'message':
   await api('message',{id,message:data.message});
   $('#editor textarea').value='';
   offset=0;
   await Promise.all([thread(id),render()]);
   return;
 case 'quick':
   filters={};
   section=id;offset=0;person=null;
   await render();
   return act('create');
 case 'tab':filters={};section=id;offset=0;person=null;break;
 case 'person':filters={};section='Profile';offset=0;person=id;break;
 case 'next':offset+=12;break;
 case 'prev':offset=Math.max(0,offset-12);break;
 default:
   if(['remove','withdraw'].includes(action)&&!confirm(action==='remove'?'Delete this entry and all its responses?':'Withdraw this proposal and delete the conversation for both participants?'))return;
   await api(action,{...data,id});modal.close();offset=0;if(action==='publish'||action==='reply')filters={};
   if(action==='profile')return start();
   if(action==='reply')section='Inbox';
 }
 await render();
}
async function run(task){
 if(busy)return;
 busy=true;notice('');
 try{await task();}catch(e){notice(e.message);}finally{busy=false;}
}
$('#dismiss').onclick=()=>modal.close();
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action]');
 if(b)run(()=>act(b.dataset.action,b.dataset.id));
});
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target;
 run(()=>act(f.dataset.action,f.dataset.id,Object.fromEntries(new FormData(f))));
});
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
run(async()=>{try{await start();}catch(e){if(!me){gate(location.hash==='#activate');if(e.message==='Sign in to continue.')return;}throw e;}});
