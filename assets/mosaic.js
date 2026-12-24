(()=>{
const palettes=['092e32 08665b 95ffbc','301e53 6743ab efbcff','ffdbb7 ffad81 a02c12','172651 2556ab 89ecff','e5f8be bce985 086051','421932 a32c58 ffa889','d3e9ff 9dbffd 233b9e','102529 31474d ffcc6b','f3d7fa cdb7fb 6636a1','3d221c ad4621 ffda90']
const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
function art(k){
let g=[
()=>many(24,i=>'<ellipse cx="290" cy="389" rx="181" ry="79" transform="rotate('+i*7+' 290 389)"/>'),
()=>many(28,i=>'<path d="M-5 '+(256+i*5)+' C120 480 250 '+(100+i*9)+' 410 '+(277+i*5)+'"/>'),
()=>many(10,i=>'<path d="M55 '+(299+i*12)+'l152 -69 152 69 -152 69z"/>'),
()=>many(20,i=>'<circle cx="110" cy="420" r="'+(10+i*10)+'"/>')+'<circle cx="318" cy="281" r="39" fill="currentColor"/>',
()=>many(13,i=>'<path d="M'+i*28+' 410v-58l90 -90v-34"/><circle cx="'+(90+i*28)+'" cy="224" r="4"/>'),
()=>many(29,i=>'<rect x="164" y="227" width="211" height="211" rx="38" transform="rotate('+i*3+' 269 332) scale(1)" opacity="'+(.2+i*.028)+'"/>'),
()=>many(32,i=>'<path stroke-width="7" d="M'+i*13+' 403v-'+(110+Math.sin(i*.27)*56)+'"/>'),
()=>many(19,i=>'<path d="M-20 430 Q'+i*18+' 115 420 '+(262+i*9)+'"/>'),
()=>many(21,i=>'<rect x="'+(56+i*8)+'" y="'+(223+i*6)+'" width="157" height="157" rx="4"/>'),
()=>many(40,i=>'<circle cx="'+(i*11)+'" cy="'+(314+44*Math.sin(i*.26))+'" r="39"/>'),
()=>many(20,i=>'<path d="M'+i*22+' 235l-94 172M0 '+(235+i*i*.73)+'h400"/>'),
()=>many(12,i=>'<path d="M'+(i*42-60)+' 408l110 -175 110 175" stroke-width="3"/>')
][k]()
return '<svg aria-hidden="true" viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-width="1.45">'+g+'</svg>'
}
let index=0
const cache=new Map()
function decorate(el,title,tag,i){
 const key=title.textContent
 if(i==null){if(!cache.has(key))cache.set(key,index++);i=cache.get(key)}
 const k=i%12,[a,b,c]=palettes[(i*3+Math.floor(i/12))%10].split(' ')
 el.classList.add('artboard')
 el.style.cssText+=';--a:#'+a+';--b:#'+b+';--c:#'+c+';--ink:' +([2,4,6,8].includes(palettes.indexOf([a,b,c].join(' ')))?'#112733':'#fff')+';--size:'+(key.length>82?6:key.length>55?7.1:8.7)+'cqw'
 const label=document.createElement('span')
 label.className='eyeline';label.textContent=tag
 el.prepend(label);el.insertAdjacentHTML('beforeend',art(k))
 title.title=key
}
const grid=document.querySelector('#tiles')
if(grid){for(let i=0;i<120;i++){
 let item=document.createElement('article')
 item.innerHTML='<h3>'+['What happens inside a chip?','From silicon to satellites','A new way to test logic','Inside an open processor','When a single bit matters'][i%5]+'</h3>'
 grid.append(item);decorate(item,item.firstChild,'SAGE  /  PULSE',i)
}return}
function sync(){
 document.querySelectorAll('.sp-cover:not(.artboard)').forEach(e=>{
 const h=e.querySelector('h3');if(h)decorate(e,h,e.querySelector('.sp-cover-label')?.textContent||'SAGE Pulse')
 })
 document.querySelectorAll('.timeline .entry[data-kind="Post"] > h3').forEach(h=>{
 const p=h.parentNode
 if(p.querySelector('img,video,iframe,pre,.artboard'))return
 const a=p.querySelector(':scope > a[href]')
 const box=document.createElement(a?'a':'div')
 if(a){box.href=a.href;box.rel='noopener noreferrer';box.target='_blank';a.hidden=true}
 h.before(box);box.append(h);decorate(box,h,a?'SAGE / LINK':'SAGE / COMMUNITY')
 })
 document.querySelectorAll('.social-actions button,.entry footer button,.quick-add,.profile-head [data-action=shareProfile]').forEach(b=>{
 if(!b.querySelector('svg')&&!b.matches('.quick-add,[data-action=shareProfile]'))return
 if(b.matches("[data-action=shareProfile]")&&!b.querySelector("svg"))b.insertAdjacentHTML("beforeend",'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none"><path d="M12 16V3M7 8l5-5 5 5M4 13v8h16v-8"/></svg>')
 const name=b.textContent.trim()
 if(!name)return
 if(!b.classList.contains('glyph')){b.classList.add('glyph');b.dataset.original=b.getAttribute('aria-label')||''}
 const label=b.dataset.original||name
 b.title=label;b.setAttribute('aria-label',label);b.dataset.n=name.match(/\d+/)?.[0]||''
 })
 document.querySelectorAll('.profile-intro:not(.arranged)').forEach(e=>{
 e.classList.add('arranged')
 const tools=e.querySelectorAll(':scope > button,:scope > .setup-nudge')
 if(tools.length){const d=document.createElement('details');d.innerHTML='<summary>Profile tools</summary>';d.append(...tools);e.append(d)}
 })
}
let ready=false
new MutationObserver(()=>{if(!ready){ready=true;requestAnimationFrame(()=>{ready=false;sync()})}}).observe(document.body,{childList:true,subtree:true})
sync()
})()
