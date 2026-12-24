/* Enhance section headings without replacing the app's routing or forms. */
(()=>{
 const root=document.querySelector('#view')
 if(!root)return
 const notes={Marketplace:'Find design briefs, reusable IP and engineering services.',Network:'Discover engineers by skill and area of expertise.',Industry:'Explore fabrication, packaging and testing partners.',Academy:'Browse courses and learn from community projects.',Companies:'Explore company profiles and their listings.',Careers:'Find roles in design, verification and manufacturing.',Saved:'Return to the items you saved.',Inbox:'Manage messages, responses and project conversations.'}
 function enhance(){
  const key=root.dataset.area, identity=root.querySelector('.section-head .identity')
  if(identity && notes[key] && identity.querySelector('h1')?.textContent===key && !identity.querySelector('.ui-context')){
   const p=document.createElement('p');p.className='ui-context';p.textContent=notes[key];identity.append(p)
  }
  root.querySelectorAll('.discover-tabs button,.hub-tabs button,.market-switch button,.channels button').forEach(el=>{
   if(!el.hasAttribute('role'))el.setAttribute('aria-pressed',String(el.matches('.selected,.active')))
  })
 }
 new MutationObserver(enhance).observe(root,{childList:true})
 enhance()
})()
