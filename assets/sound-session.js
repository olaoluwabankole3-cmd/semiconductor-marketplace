(()=>{
 const idle=30*60*1000
 let enabled=false,away=0,player=null
 const suppressed=new WeakSet()
 function setNative(video,on){
  if(video.muted===!on)return
  suppressed.add(video)
  video.muted=!on
 }
 function paint(){
  if(!player)return
  const b=player.toggle
  b.setAttribute('aria-label','Video sound')
  b.innerHTML='<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h4l5-4v14l-5-4H3z"/><path d="'+(enabled?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 10l5 5m0-5-5 5')+'"/></svg>'
  b.setAttribute('aria-pressed',String(enabled))
  b.title='Sound for this and upcoming videos'
 }
 function remember(on){
  enabled=on
  paint()
 }
 function start(video){
  setNative(video,enabled)
  video.play().catch(err=>{
   if(err.name==='NotAllowedError'&&enabled&&video.isConnected){
    setNative(video,false)
    video.play().catch(()=>{})
   }
  })
 }
 document.addEventListener('volumechange',e=>{
  const v=e.target
  if(!v.matches?.('.ed-film,.sp-native'))return
  if(suppressed.delete(v)||v.paused)return
  remember(!v.muted&&v.volume>0)
 },true)
 function attach(node,screen){
  const yt=node.src.startsWith('https://www.youtube-nocookie.com/')
  if(!yt&&node.tagName!=='VIDEO')return ()=>{}
  const toggle=document.createElement('button')
  toggle.className='sound-switch';toggle.type='button'
  const link=screen.parentElement.querySelector('.sp-out')
  if(link){
   const row=document.createElement('div')
   row.className='watch-row';link.before(row);row.append(link,toggle)
  }else screen.after(toggle)
  player={node,toggle};paint()
  const origin='https://www.youtube-nocookie.com'
  const send=data=>node.contentWindow?.postMessage(JSON.stringify(data),origin)
  const command=func=>send({event:'command',func,args:[]})
  let ready=false
  function listen(e){
   if(e.origin!==origin||e.source!==node.contentWindow)return
   let msg
   try{msg=JSON.parse(e.data)}catch{return}
   if(!msg||!['initialDelivery','infoDelivery','onReady'].includes(msg.event))return
   if(!ready){
    ready=true
    command(enabled?'unMute':'mute')
    return
   }
   if(typeof msg.info?.muted==='boolean'&&msg.info.playerState!==-1)remember(!msg.info.muted)
  }
  if(yt){
   window.addEventListener('message',listen)
   node.addEventListener('load',()=>send({event:'listening',id:node.id}),{once:true})
  }
  toggle.onclick=()=>{
   remember(!enabled)
   if(yt){command(enabled?'unMute':'mute');command('playVideo')}
   else{setNative(node,enabled);if(node.paused)start(node)}
  }
  return ()=>{window.removeEventListener('message',listen);toggle.remove();if(link?.parentElement?.classList.contains("watch-row"))link.parentElement.replaceWith(link);if(player?.node===node)player=null}
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden)away=Date.now()
  else if(away){
   if(Date.now()-away>=idle){remember(false);document.querySelectorAll('video.ed-film,video.sp-native').forEach(v=>setNative(v,false))}
   away=0
  }
 },true)
 window.SageSound={start,attach,get enabled(){return enabled}}
})()
