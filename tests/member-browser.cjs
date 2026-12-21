// Run from the repository root with playwright-core and a local Chromium binary.
// All requests are intercepted. No real accounts or external services.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://member.invalid';
(async()=>{
 const bin=process.env.QA_BROWSER==='packaged'?require('@sparticuz/chromium'):null;
 const browser=await chromium.launch(bin?{args:bin.args.filter(a=>a!=='--single-process'),executablePath:await bin.executablePath()}:{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
 for(const [width,height] of [[390,844],[320,568],[844,390],[700,815],[768,1024],[1024,768],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<=700,hasTouch:width<=700});
  page.setDefaultTimeout(3500);
  const errors=[],profile={id:'me',name:'Test Member',skills:'FPGA, RTL',headline:'Verification engineer',goal:'Design'};
  page.on('pageerror',e=>errors.push(e.message));
  let seen=false;
  const events=['Reply','Helpful','Helpful','Like'].map((kind,i)=>({kind,name:'Peer '+i,title:'Sample project',id:'post',fresh:i<3,at_time:new Date().toISOString()}));
  let release,requests=0,stale=true;
  const rows=[{body:'Test conversation',id:1,sent:false,created_at:new Date().toISOString()}];
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   const send=json=>route.fulfill({json});
   if(url.pathname==='/api/wire')return send({items:[]});
   if(url.pathname==='/api/member'){
    const b=req.postDataJSON();
    if(b.action==='seen'){seen=true;return send({});}
    if(b.action==='updates')return send({events:events.map(e=>({...e,fresh:!seen&&e.fresh})),asof:new Date().toISOString()});
    if(b.action==='state')return send({uid:'me',profile});
    if(b.action==='inboxStatus')return send({dmUnread:0,latest:stale?null:String(rows.length),thread:b.peer?String(rows.length):null});
    if(b.action==='browse'){
     requests++;
     const post={kind:'Post',id:'post',title:'FPGA verification',profiles:{name:'Test Peer'},owner:'peer',details:'A sample implementation.'};
     return send({counts:{direct:stale?0:1,events:seen?[]:events},rows:b.direct?[{name:'Test Peer',...rows.at(-1),id:'peer'}]:b.view==='Home'?[post]:b.view==='Network'?[{id:'new',name:'New Peer',skills:'rtl',headline:'Design'},{id:'peer',name:'Test Peer',skills:'RTL',headline:'Verification'}]:[]});
    }
    if(b.action==='direct'){
     if(b.id==='new'){
      assert.equal(b.mode,'open');
      return send({name:'New Peer',intro:true,rows:[]});
     }
     if(b.mode==='send'){
      await new Promise(resolve=>{release=resolve});
      rows.push({body:b.message,sent:true,id:rows.length+1,created_at:new Date().toISOString()});
     }
     return send({name:'Test Peer',rows});
    }
    return send({});
   }
   const path='.'+url.pathname;
   return fs.existsSync(path)&&fs.statSync(path).isFile()?route.fulfill({path}):route.abort();
  });
  const check=async stage=>{
    const bounds=await page.evaluate(async()=>{await document.fonts.ready;return [innerWidth,document.documentElement.scrollWidth,...Array.from(document.querySelectorAll('dialog[open]')).map(d=>d.scrollWidth-d.clientWidth)]});
    assert.ok(bounds[0]===width&&bounds[1]<=width&&!(bounds[2]>1),width+' '+stage+' '+bounds);
    assert.deepEqual(errors,[]);
  };
  const click=s=>page.locator(s).first().click();
  const open=async name=>{
    if(width<=700&&name==='Profile'&&await page.locator('nav .dock-post').isVisible()){
      await click('[data-action=account]');await click('dialog [data-id="Profile"]');
    }else if(!await page.locator('nav [data-id="'+name+'"]').isVisible()){
      await click('nav .all-menu');await click('dialog [data-id="'+name+'"]');
    }else await click('nav [data-id="'+name+'"]');
    await page.waitForSelector('#view[data-area="'+name+'"]');
    const visible=await page.isVisible('nav [data-id="'+name+'"]');
    assert.deepEqual(await page.locator('nav [aria-current=page]:visible').evaluateAll(nodes=>nodes.map(n=>n.dataset.id)),[visible?name:'More']);
    await check(name);
  };
  try{
   await page.goto(origin+'/app/index.html');
   await page.waitForSelector('.timeline .entry');await check('feed');
   await click('[data-action=unreadActivity]');
   await page.waitForSelector('dialog .activity-item');
   assert.equal(await page.locator('dialog .activity-item').count(),2);
   await check('unread activity');
   await click('[data-action=refreshActivity]');
   await page.waitForSelector('[data-action=activityFilter].selected[data-id=unread]');
   await click('[data-action=seen]');
   await page.getByText('You’re caught up.').waitFor();
   await click('#dismiss');assert.ok(await page.isHidden('.return-strip'));
   const prompt=page.locator('.sage-prompt h3');
   assert.match(await prompt.innerText(),/simulation passes/);
   await click('[data-action=nextPrompt]');
   const question=await prompt.innerText();
   assert.match(question,/core runs out/);
   await click('[data-action=answerPrompt]');
   assert.equal(await page.inputValue('dialog [name=title]'),question);
   assert.equal(await page.inputValue('dialog [name=details]'),'');
   await check('draft');await click('#dismiss');await click('[data-action=hidePrompt]');
   await page.waitForSelector('.sage-prompt',{state:'detached'});
   await open('Profile');await open('Network');
   await click('[data-action=peerTopic][data-id=RTL]');
   await page.waitForSelector('[data-action=peerTopic][aria-pressed=true]');
   await page.waitForSelector('article .peer-reason');
   await click('article [data-action=dm][data-id=new]');
   await click('[data-action=suggestIntro]');
   assert.match(await page.inputValue('dialog textarea'),/both listed RTL/);
   await page.fill('dialog textarea','My own question');
   await check('introduction');await click('#dismiss');
   await click('article [data-action=dm][data-id=new]');
   await page.waitForSelector('dialog textarea');
   assert.equal(await page.inputValue('dialog textarea'),'My own question');
   await click('#dismiss');
   await click('article [data-action=dm][data-id=peer]');await page.waitForSelector('.direct-log .bubble');
   await click('#dismiss');await open('Inbox');
   await page.waitForSelector('.dm-row');stale=false;
   await click('[data-action=listings]');await click('.inbox-filter summary');await click('form[data-action=pipeline] [data-action=listings]');
   await page.waitForSelector('.inbox-filter:not([open]) summary');
   await click('[data-action=dmList]');
   await click('.dm-row [data-action=dm]');await page.waitForSelector('.direct-log .bubble');
   const field='dialog textarea',submit='dialog form button.primary';
   const sendSlow=async()=>{
    release=null;
    const pending=page.waitForRequest(r=>r.postData()?.includes('"mode":"send"'));
    await click(submit);await pending;
    for(let i=0;!release&&i<50;i++)await new Promise(r=>setTimeout(r,10));
    assert.ok(release);
   };
   await page.fill(field,'First reply');await sendSlow();
   await page.fill(field,'Second reply');release();
   await page.getByText('First reply',{exact:true}).waitFor();
   assert.equal(await page.inputValue(field),'Second reply');
   await check('chat');
   await sendSlow();await click('#dismiss');release();
   await page.waitForSelector('#confirmation:has-text("Message sent")');
   assert.equal(await page.locator('dialog').isVisible(),false);
   await click('.dm-row [data-action=dm]');await page.getByText('Second reply',{exact:true}).waitFor();
   assert.equal(await page.inputValue(field),'');
   await check('reopen');console.log('PASS',width,height,'browse requests',requests);
  }finally{await page.close();}
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
