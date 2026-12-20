// Run with playwright-core and @sparticuz/chromium in a disposable test build.
// Intercept every browser request. No external data, accounts or real signups.
const {chromium}=require('playwright-core');
const bin=require('@sparticuz/chromium');
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin='https://test.invalid';
(async()=>{
 const browser=await chromium.launch({args:bin.args.filter(arg=>arg!=='--single-process'),executablePath:await bin.executablePath(),headless:true});
 try{
 for(const width of [320,360,375,390,414,430,700,768,1024,1366]){
  const page=await browser.newPage({viewport:{width,height:width===320?568:815},isMobile:width<=700,hasTouch:width<=700});
  const errors=[];
  page.setDefaultTimeout(2800);
  page.on('pageerror',e=>errors.push(e.message));
  let trial='free';let focusChoice="",hiddenChoice=0;
  let decision,assigned=false,enrollment=true,circuit,entered=false,review,teamNotes=[],versions=[[]];
  let user=null,seq=0,fresh=false,ws,joined=false;
  const wake=()=>{seq++;fresh=true;ws.send(JSON.stringify({topic:'realtime:test',event:'broadcast',payload:{event:'refresh'}}));};
  await page.routeWebSocket('**/realtime/v1/websocket*',socket=>{
    ws=socket;socket.onMessage(raw=>{
     const msg=JSON.parse(raw);
     socket.send(JSON.stringify({...msg,event:'phx_reply',payload:{status:'ok'}}));
     joined=true;
    });
  });
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if((route.request().postData()||'').includes('private-test-role')||url.href.includes('private-test-role'))errors.push('role text transmitted');
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/api/wire')return route.fulfill({json:{items:[{title:'Packaging update',url:'https://example.org/fab',source:'Test publisher',topic:'Fabrication',date:'2026-12-14'},{title:'Test chip design',url:'https://example.org/',source:'Test publisher',topic:'Design',date:'2026-12-15'}]}});
    if(url.pathname==='/api/intake')return route.fulfill({json:{open:false}});
    if(url.pathname==='/api/founder'){
      const b=route.request().postDataJSON();
      if(b.action==='planMetrics')return route.fulfill({json:{eligible:5,started:3,active:1,paused:0,cancelled:1,expired:1,interested:2}});
      if(b.action==='study'){
       if(b.op==='pause')enrollment=false;
       if(b.op==='resume')enrollment=true;
       return route.fulfill({json:{capacity:20,invite:'sample-invite',accepting:enrollment,results:[{track:'Design',device:'Phone',outcome:'Blocked',ease:2,note:'Private test note'}]}});
      }
      const item={id:'sample',case_member:'Case user',reported_entry:'reported',topic:'Report abuse',message:'Review this example.',created_at:new Date().toISOString(),status:'Open',entry:{kind:'Post',title:'Example item',details:'Fictional post for founder review.'}};
      return route.fulfill({json:{authenticated:true,items:[item],members:[],records:[],more:false}});
    }
    if(url.pathname==='/api/member'){
      const b=route.request().postDataJSON();
      if(b.action==='study'){
       if(b.op==='join')user.study={active:true,track:b.track};
       if(b.op==='answer')Object.assign(user.study,b);
       if(b.op==='leave')user.study={active:false};
       return route.fulfill({json:user.study});
      }
      if(b.action==='publishLogic'){
       circuit={...require(process.cwd()+'/app/logic.js').record(b.key,b.gates),id:'testlogic',owner:'me',details:b.details};
       return route.fulfill({json:{}});
      }
      if(b.action==='reputation'){
       const skill={skill:'Digital logic',specialist:true,peers:2,projects:2};
       if(b.op==='write')review={reviewer:'me',name:'QA Member',...b,id:'note',created_at:new Date().toISOString()};
       if(b.op==='remove')review=null;
       const response={people:[{...skill,id:'peer',name:'Example',headline:'RTL',evidence:'example-project'}],name:'Example',skills:[skill],events:[],owner:'peer',title:'Example design',details:'A test project.',version:'sample',canReview:!review,reviews:review?[review]:[]};
       return route.fulfill({json:response});
      }
      const solved=[{key:'alarm',id:'testlogic',gates:2}];
      if(b.action==='explorer')return route.fulfill({json:{items:b.key&&b.key!=='alarm'?[]:[{...circuit,profiles:{name:'Example member'}}]}});
      if(b.action==='plan'){
       if(b.op==='start'&&b.confirm||b.op==='resume')trial='trial';
       if(b.op==='cancel')trial='cancelled';
       const report=['Design','Research','Systems','Verification'].map(unit=>({unit,projects:2,engineers:3,reviewers:1,revisions:3,pending:1,changes:0,approved:1}));
       return route.fulfill({json:{company:'Example team',reviewed:true,status:trial,expires:'2027-03-01T12:00:00Z',asof:new Date().toISOString(),report}});
      }
      if(b.action==='intelligence'){
       if(b.op==='focus')focusChoice=b.focus;
       if(b.op==='hide')hiddenChoice=1;
       if(b.op==='restore')hiddenChoice=0;
       return route.fulfill({json:{focus:focusChoice,hidden:hiddenChoice,keywords:['UVM'],evidence:[],progress:{solved:[]},picks:[],people:hiddenChoice?[]:[{name:'QA Peer',headline:'RTL',id:'peer',reason:'Shared interest'}]}});
      }
      if(b.action==='organization'){
       if(b.op==='decide')decision={name:'QA',created:new Date().toISOString(),note:b.note,verdict:b.verdict};
       return route.fulfill({json:{id:'managed',company:{name:'Test team',reviewed:true},teams:[],members:[{name:'Test engineer',id:'engineer',accepted:true,job:'Engineer',unit:'Design'}],projects:[{id:'assigned',title:'Review example',head:2,name:'Partner lab',department:'Research',status:'Awaiting review'}]}});
      }
      if(b.action==='design'){
       if(b.op==='invite')assigned=true;
       if(['managed','assigned'].includes(b.id)){
        const owner=b.id==='managed';
        return route.fulfill({json:{id:b.id,owner:owner?'me':'manager',title:'Company sensor',task:'alarm',head:2,revision:2,gates:[['NOT','B'],['AND','A','G1']],summary:'QA revision',created:new Date().toISOString(),people:[],notes:[],org:{department:'Design',role:owner?'Manager':'Reviewer',active:true,decisions:decision?[decision]:[],canReview:!owner&&!decision,available:owner&&!assigned?[{id:'engineer',name:'Test engineer',role:'Engineer',unit:'Design'}]:[]}}});
       }
       if(b.op==='save')versions.push(b.gates);
       if(b.op==='note')teamNotes.push({body:b.content,name:'QA',created:new Date().toISOString()});
       const rev=b.revision||versions.length;
       return route.fulfill({json:{id:'room',rooms:[],title:'Shared sensor',task:'alarm',owner:'me',head:versions.length,revision:rev,gates:versions[rev-1],author:'QA',summary:'Design test',created:new Date().toISOString(),people:[{id:'me',name:'QA',accepted:true}],notes:rev===2?teamNotes:[]}});
      }
      if(b.action==='passport')return route.fulfill({json:{items:circuit?[circuit]:[],progress:{solved,level:'I'}}});
      if(b.action==='arena'){
       if(b.op==='enter')entered=true;
       if(b.op==='list')return route.fulfill({json:{eligible:true,rounds:[{id:'example',sponsor:'other',name:'Example lab',task:'equal',offer:'Portfolio feedback',ends:'2027-01-01'}]}});
       return route.fulfill({json:{entered,solved,task:b.room==='relay'?'sum':'alarm',open:[],total:Number(entered),ranked:entered?[{members:[{name:'QA Member',member:'me'}],gates:2,rank:1}]:[]}});
      }
      if(b.action==='storyThreads')return route.fulfill({json:{items:[{id:'existing',link:'https://example.org/fab'}]}});
      if(b.action==='updates')return route.fulfill({json:{events:['Reply','Repost','Helpful'].map(kind=>({kind,id:'existing',title:'Chip news',fresh:true,name:'Peer',at_time:new Date().toISOString()}))}});
      if(b.action==='inboxStatus')return route.fulfill({json:{
       dmUnread:Number(fresh),incoming:fresh?String(seq):null,latest:seq?String(seq):null,thread:b.peer?String(seq):null,
       connection:{url:'wss://test.invalid/realtime/v1/websocket',topic:'test',key:'dummy'}
      }});
      if(b.action==='browse'&&b.direct)return route.fulfill({json:{rows:[{name:'Test peer',id:'peer',body:'Sample',fresh,created_at:new Date().toISOString()}],counts:{unread:Number(fresh),dmUnread:Number(fresh),direct:1}}});
      if(b.action==='direct'){
       fresh=false;
       return route.fulfill({json:{name:'Test peer',rows:Array.from({length:seq},(_,i)=>({body:'Incoming '+(i+1),id:i+1,sent:false,created_at:new Date().toISOString()}))}});
      }
      if(b.action==='browse'&&b.view==='Home'&&b.latest)return route.fulfill({json:{rows:[{id:'reported',owner:'peer',profiles:{name:'Test peer'},kind:'Post',title:'Example item',details:'Fictional post for review.'}]}});
      if(b.action==='requests')return route.fulfill({json:{items:[]}});
      if(b.action==='state'&&!user)return route.fulfill({status:401,json:{message:'Sign in to continue.'}});
      if(b.action==='login')user={uid:'me',admin:true,company:{name:'Test team',reviewed_at:'2026-12-01'}};
      if(b.action==='profile')user.profile=b;
      return route.fulfill({json:b.action==='state'?user:b.action==='browse'?{rows:[],counts:{unread:3}}:{}});
    }
    const path='.'+url.pathname;
    if(!fs.existsSync(path))return route.fulfill({status:404,body:''});
    return route.fulfill({path});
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
   await page.goto(origin+'/tour/lab.html');await check('public mission');
   assert.equal(await page.textContent('#score'),'2 / 4 tests passed');
   await click('label:has([value=invert]) span');
   assert.equal(await page.textContent('#score'),'4 / 4 tests passed');
   await check('solved mission');
   await click('label:has([value=OR]) span');assert.ok(await page.locator('tr.fail').count());
   await page.reload();await page.waitForSelector('#score');await check('practice reset');
   await page.goto(origin+'/app/index.html?join=1&role=Design');await page.waitForSelector('[name=username]');await check('design signup');
   for(const path of ['/404.html','/tour/brief.html','/app/privacy.html','/early-access/index.html','/early-access/privacy.html','/index.html']){
    await page.goto(origin+path);await check(path);
    if(path==='/early-access/index.html')assert.equal(await page.locator('form:visible').count(),0);
   }
   if(width<=900){
    await click('#menu');await page.waitForSelector('#navlinks');await check('open navigation');
    await page.keyboard.press('Escape');assert.equal(await page.locator('#navlinks').isVisible(),false);
   }
   await page.goto(origin+'/app/index.html');
   await page.waitForSelector('[name=email]');await check('sign in');
   await click('[data-action=signup]');await check('join');
   await click('[data-action=gate]');
   await page.fill('[name=email]','qa@example.org');await page.fill('[name=password]','sample-only-test');
   await click('form button.primary');await page.waitForSelector('[name=skills]');
   await check('onboarding');await page.fill('[name=name]','QA Member');
   await page.fill('[name=headline]','Verification engineer');await click('[data-action=skill]');
   await click('form button.primary');
   await page.waitForSelector('.home .story h3');await check('home');
   assert.match(await page.textContent('#confirmation'),/Profile saved/);
   assert.doesNotMatch(await page.innerText('#view'),/Welcome,/);
   await page.waitForSelector('.story [data-action=showPost][data-id=existing]');
   await check('join discussion');
   if(width>=1100){
    await click('#account .bell[data-action=updates]');
    await page.waitForSelector('dialog [data-action=openRepost]');
    assert.match(await page.innerText('dialog'),/Replied to your comment/);
    assert.match(await page.innerText('dialog'),/Found your post helpful/);
    await check('notifications');await click('#dismiss');
   }
   await click('.discover-tabs [data-id=news]');
   await click('[data-action=newsTopic][data-id=Design]');await check('news topic');
   await click('[data-action=discussStory]');
   assert.equal(await page.inputValue('dialog [name=link]'),'https://example.org/');
   await click('#dismiss');
   if(width<=700){
    const layout=await page.evaluate(()=>({
     feed:document.querySelector('.feedhead').getBoundingClientRect().bottom,
     dock:document.querySelector('nav').getBoundingClientRect().top,
     icons:document.querySelectorAll('nav button .mobile-mark').length,
     controls:[...document.querySelectorAll('nav button, #account button')].filter(b=>b.offsetWidth>0).map(b=>[b.offsetWidth,b.offsetHeight])
    }));
    assert.ok(layout.feed<layout.dock&&layout.icons>=5&&layout.controls.every(([w,h])=>w>=44&&h>=44),JSON.stringify(layout));
   }
   if(width<=700){
    assert.equal(await page.locator('nav button:visible').count(),5);
    assert.equal(await page.locator('nav .phone-badge:visible').count(),1);
    await click('[data-action=account]');await check('account');
    await page.waitForSelector('dialog a[href="/founder/"]');await click('#dismiss');
    await click('[data-action=searchToggle]');await check('expanded search');
    await page.fill('.stream input[name=search]','RTL');
    await click('[data-action=searchToggle]');
    assert.ok(await page.locator('.stream input[name=search]').isHidden());
   }
   assert.ok(joined,'no socket handshake');
   wake();await page.waitForSelector('#dm-notice');await check('incoming notification');
   await click('#dm-notice [data-action=dmList]');await page.waitForSelector('.dm-row.unread');
   await click('.dm-row [data-action=dm]');await page.waitForSelector('.direct-log .bubble');
   await page.fill('dialog textarea','Unsent text');
   wake();await page.getByText('Incoming 2',{exact:true}).waitFor();
   assert.equal(await page.inputValue('dialog textarea'),'Unsent text');
   await check('live chat');await click('#dismiss');
   await open('Home');await click('.discover-tabs [data-id=latest]');await click('[data-action=reportView]');
   await page.fill('dialog textarea','Review this example.');await check('report item');await click('dialog form button.primary');
   await page.waitForSelector('#confirmation:has-text("Report sent")');
   await open('Profile');
   await click('.profile-intro [data-action=repHistory]');await check('specialist');
   await click('dialog [data-action=repFind]');await check('skill search');
   await click('dialog [data-action=repProject]');await click('.write-review summary');
   await page.fill('dialog [name=note]','Checked every state and confirmed the output table.');
   await page.check('dialog [name=endorsed]');await check('write review');
   await click('form[data-action=repWrite] button.primary');
   await page.waitForSelector('dialog strong:has-text("Endorsed")');await check('published review');
   page.once('dialog',d=>d.accept());await click('[data-action=repRemove]');
   await page.waitForSelector('.write-review');await click('#dismiss');
   await click('.profile-intro [data-action=plans]');await check('trial offer');
   await click('dialog [data-id=start]');await click('dialog [data-id=report]');
   await page.waitForSelector('.team-plan strong:has-text("8 projects")');await check('trial report');
   await click('dialog [data-action=plans]');page.once('dialog',d=>d.accept());
   await click('dialog [data-id=cancel]');await click('dialog [data-id=resume]');
   await page.waitForSelector('dialog [data-id=report]');await click('#dismiss');
   await click('.profile-intro [data-action=intel]');await check('intelligence');
   await page.selectOption('#intel-focus','Verification');await click('[data-action=intelApply]');
   await page.waitForSelector('.intel h2:has-text("Verification")');
   await click('[data-action=intelHide]');await page.waitForSelector('[data-action=intelRestore]');
   await click('[data-action=intelRestore]');await page.waitForSelector('[data-action=intelHide]');
   await click('[data-action=intelRole]');await page.fill('#intel-role','private-test-role FPGA and UVM');
   await click('[data-action=intelAnalyze]');await page.waitForSelector('#intel-result strong:has-text("Verification")');
   await check('role comparison');await click('#dismiss');
   await click('.profile-intro [data-action=orgHub]');await check('company team');
   await click('dialog [data-action=passport]');await click('[data-action=orgRecruit]');await check('recruitment');
   await click('dialog [data-action=orgHub]');await click('[data-action=orgNew]');
   await page.fill('dialog [name=title]','Company design');await click('form[data-action=orgCreate] button.primary');
   await page.waitForSelector('form[data-action=orgAssign]');await check('assignment');
   await click('form[data-action=orgAssign] button.primary');await page.waitForSelector('form[data-action=orgAssign]',{state:'detached'});
   await click('dialog [data-action=orgHub]');await click('dialog [data-id=assigned]');
   await page.selectOption('dialog [name=verdict]','Approved');await check('reviewer');
   assert.equal(await page.locator('dialog [data-action=teamEdit]').count(),0);
   await page.fill('dialog [name=note]','Checked each possible input.');
   page.once('dialog',d=>d.accept());await click('form[data-action=orgDecide] button.primary');
   await page.waitForSelector('dialog article:has-text("Approved")');await check('decision');await click('#dismiss');
   await click('.profile-intro [data-action=teamList]');await click('[data-action=teamNew]');
   await page.fill('dialog [name=title]','Shared sensor');await click('form[data-action=teamCreate] button.primary');
   await click('[data-action=teamEdit]');await check('team circuit editor');
   await page.selectOption('dialog [name=Gate]','NOT');await page.selectOption('dialog [name=Left]','B');
   await click('form[data-action=teamGate] button.primary');await page.waitForSelector('#team-preview svg');
   await page.fill('dialog [name=summary]','Invert mute signal');await click('form[data-action=teamSave] button.primary');
   await page.waitForSelector('[data-action=teamRevision]');await check('saved design');
   await page.fill('dialog [name=body]','Check the negative polarity.');await click('form[data-action=teamNote] button.primary');
   await page.waitForSelector('dialog article:has-text("negative polarity")');await check('team discussion');
   await click('[data-action=teamRevision]');await page.waitForSelector('dialog h3:has-text("Discussion · v1")');
   await click('#dismiss');
   await click('.profile-intro [data-action=missions]');await check('mission catalogue');
   await click('[data-action=buildLogic][data-id=alarm]');await check('gate editor');
   await page.selectOption('[name=Gate]','NOT');await page.selectOption('[name=Left]','B');
   await click('form[data-action=addGate] button.primary');
   await page.waitForSelector('select[name=Right] option[value=G1],select[name=Right] option:has-text("G1")',{state:'attached'});
   await click('form[data-action=addGate] button.primary');
   await page.fill('dialog [name=details]','Invert mute before combining signals.');
   await check('logic review');await click('form[data-action=publishLogic] button.primary');
   await click('.profile-intro [data-action=passport]');await check('passport');
   await click('dialog [data-action=competitions]');await check('competitions');
   await click('[data-action=hostForm]');await check('company opportunity');
   await click('dialog [data-action=competitions]');
   await click('[data-action=board][data-id=relay]');await check('team');
   await click('dialog [data-action=competitions]');
   await click('[data-action=board][data-id=alarm]');
   await click('[data-action=enterRound]');await page.waitForSelector('.standing');await check('standings');
   await click('#dismiss');await click('.profile-intro [data-action=passport]');
   await click('dialog [data-action=inspectLogic]');await check('chip dna');
   await click('dialog [data-action=toggleLogic]');
   await page.waitForSelector('.dna-control output b:has-text("1")');
   await page.selectOption('#dna-trace','G1');
   await page.waitForSelector('.component.chosen');
   await click('[data-action=dnaCompare]');await click('.dna-tile:has-text("SAGE alternate")');
   await page.waitForSelector('.dna-layout.two');await check('compare circuits');
   await click('dialog [data-action=dnaBrowse]');await check('design library');
   await page.selectOption('#dna-family','sum');await page.waitForSelector('.dna-tile:has-text("Two-bit comparator")',{state:'detached'});
   await click('.dna-tile:has-text("Sum bit")');await click('[data-action=dnaPair]');
   await click('.dna-tile:has-text("Carry detector")');
   await page.waitForSelector('.dna-layout.two');await check('full adder');
   await click('[data-pin=A]');await click('[data-pin=C]');
   await page.waitForSelector('.dna-control output b:has-text("2")');
   await click('#dismiss');
   await click('[data-action=edit]');await check('preview');
   await page.fill('dialog [name=name]','New name');assert.equal(await page.textContent('#preview-name'),'New name');
   await click('#dismiss');await page.goto(origin+'/tour/index.html');
   await page.waitForSelector('.home');await check('tour');
   await click('[data-action=tourMap]');await check('tour stops');
   await click('[data-action=tourCompare]');await page.waitForSelector('.bid-option');await check('proposal shortcut');await open('Home');
   if(width>700){
    await page.waitForSelector('.community-column .peer');
    assert.ok(await page.locator('.timeline .grid > .entry').first().locator('.feed-reply[data-id=clock]').count());
    assert.ok(await page.locator('.home [data-action=bid]').first().evaluate(el=>getComputedStyle(el).color!==getComputedStyle(el).backgroundColor));
    assert.ok(await page.locator('nav').evaluate(n=>n.offsetHeight<80));
    await click('[data-action=composeExtra][data-id=code]');await page.waitForSelector('dialog [name=snippet]');await click('#dismiss');
    await page.fill('.feed-reply[data-id=clock] input','Sample desktop comment');
    await click('.feed-reply[data-id=clock] button');await page.waitForSelector('.latest-reply:has-text("Sample desktop comment")');await check('desktop response');
   }else assert.equal(await page.locator('.identity-column:visible,.community-column:visible,.feed-reply:visible').count(),0);
   await click('.discover-tabs [data-id=explore]');await check('recommendations');
   await click('.discover-row [data-action=follow][data-id=rio]');
   assert.equal(await page.locator('.discover-row [data-action=follow][data-id=rio]').count(),0);
   await click('.discover-tabs [data-id=following]');await check('following');
   await page.waitForSelector('[data-action=bid]');
   await click('.discover-tabs [data-id=explore]');
   await click('.discover-row [data-action=showPost][data-id=role]');
   await page.waitForSelector('[data-action=applyJob]');await check('opportunity');
   await click('.discover-tabs [data-id=latest]');await check('chronological');
   await click('.discover-tabs [data-id=all]');await check('personalized');
   await page.waitForSelector('.match-reason');
   await click('[data-action=chooseReaction][data-id=clock]');
   await page.getByRole('button',{name:'Helpful',exact:true}).click();
   await page.waitForSelector('button.reacted[data-id=clock]');
   await click('[data-action=comments][data-id=clock]');
   await page.fill('dialog textarea','What is your clock frequency?');await click('dialog form button.primary');
   await click('dialog [data-action=replyTo]');
   await page.fill('dialog textarea','It runs at 100 MHz.');await click('dialog form button.primary');
   await page.waitForSelector('.comment[data-depth="1"]');await check('threaded reply');await click('#dismiss');
   await click('[data-action=quotePost][data-id=clock]');
   await page.fill('dialog textarea','A useful reset example for our next lab.');await click('dialog form button.primary');
   await page.waitForSelector('.entry .original');await check('repost');
   await click('[data-action=create]:visible');await page.fill('dialog [name=title]','Waveform');
   await page.fill('dialog [name=details]','A sample waveform for testing.');
   await page.setInputFiles('[name=attachment]','assets/sage-touch.png');
   await page.fill('[name=alt_text]','SAGE symbol');
   await click('.attachments summary');await page.fill('[name=snippet]','wire clk;');
   await check('image preview');await click('dialog form button.primary');
   await page.waitForSelector('.post-art img');await check('published image');
   await open('Profile');
   await click('[data-action=historyAdd][data-id=Experience]');
   await page.fill('[name=position]','FPGA engineer');
   await page.fill('[name=organization]','Test lab');
   await page.fill('[name=started]','2024');await click('dialog form button.primary');
   await page.getByText('FPGA engineer',{exact:true}).waitFor();
   await check('profile timeline');
   await click('[data-action=historyEdit]');await page.fill('[name=position]','RTL engineer');await click('dialog form button.primary');
   await page.getByText('RTL engineer',{exact:true}).waitFor();
   await click('.portfolio-title button');
   await page.fill('dialog [name=title]','Timing closure');
   await page.fill('dialog [name=details]','Test board clock closure.');
   await page.fill('dialog [name=contribution]','Timing analysis');
   await page.setInputFiles('[name=attachment]','assets/sage-touch.png');
   await page.fill('[name=alt_text]','Example image');
   await click('dialog form button.primary');
   await page.waitForSelector('.project-gallery img');await check('gallery');
   await click('[data-action=projectEditor]');await page.fill('[name=outcome]','Timing met');
   await click('dialog form button.primary');await page.waitForSelector('.outcome:has-text("Timing met")');
   await open('Network');await page.selectOption('[name=discipline]','Digital design');await click('form.filters button.primary');
   await page.waitForSelector('[data-action=person][data-id=rio]');
   await click('[data-action=person][data-id=rio]');await check('other profile');
   assert.equal(await page.locator('[data-action=historyAdd]').count(),0);
   await open('Marketplace');await click('[data-action=marketType][data-id=Suppliers]');await check('suppliers');
   await click('.section-actions [data-action=create]');await page.selectOption('dialog [name=kind]','IP');
   await page.waitForSelector('dialog [name=license_terms]');await check('IP terms');await click('#dismiss');
   await click('[data-action=marketType][data-id=Request]');await click('[data-action=compare][data-id=mine]');
   await page.waitForSelector('.bid-option');assert.equal(await page.locator('.bid-option').count(),2);await check('private comparison');
   await page.selectOption('[data-action=orderBids] select','days');await click('[data-action=orderBids] button');
   await page.waitForSelector('.bid-option:first-child [data-id=competing]');
   await click('[data-action=toggleShortlist]');await page.waitForSelector('button:has-text("Remove from shortlist")');
   await open('Home');
   await click('[data-action=bid]');await check('bid sheet');await click('#dismiss');
   await click('[data-action=applyJob]');await check('application');await click('#dismiss');
   await click('[data-action=course]');await check('course');await click('#dismiss');
   await open('Academy');await click('.hub-tabs [data-id=activity]');await page.waitForSelector('.course-card');await check('my courses');
   await click('.section-actions [data-action=create]');await page.selectOption('dialog [name=track_type]','Advanced');await check('course editor');await click('#dismiss');
   await open('Industry');
   for(const id of ['lab','probe']){await click('[data-action=save][data-id='+id+']');await page.waitForSelector('form[data-action=track][data-id='+id+']');}
   await click('.hub-tabs [data-id=saved]');await page.waitForSelector('.supplier-sheet');
   assert.equal(await page.locator('.supplier-scroll>div').count(),2);await check('supplier comparison');
   await click('.supplier-scroll [data-action=rfq]');await check('quote request');await click('#dismiss');
   await open('Careers');await click('.hub-query details:not([open]) summary');
   await page.selectOption('.hub-query [name=track_mode]','Remote');await click('.hub-query .criteria button.primary');
   await click('[data-action=applyJob]');await page.fill('dialog [name=message]','I have prototyped a DMA engine on FPGA.');await click('dialog form button.primary');
   await page.waitForSelector('nav [aria-current=page][data-id=Inbox]',{state:'attached'});
   await open('Careers');await click('.hub-tabs [data-id=activity]');await page.waitForSelector('.hub-status:has-text("Applied")');await check('my applications');
   for(const name of ['Network','Companies','Marketplace','Saved','Profile','Inbox'])await open(name);
   await click('[data-action=thread]');await page.fill('dialog textarea','Draft text');
   await click('#dismiss');await click('[data-action=thread]');
   assert.equal(await page.inputValue('dialog textarea'),'Draft text');await check('thread');
   await click('#dismiss');
   await open('Network');await click('[data-action=dm]');
   await page.fill('dialog textarea','Sample direct message');await click('dialog form button.primary');
   await page.waitForSelector('.direct-log .bubble');await check('direct reply');await click('#dismiss');
   user.admin=false;
   await page.goto(origin+'/app/index.html?join=1&role=Design#study=sample-invite');
   await page.waitForSelector('dialog [name=consent]');await check('study consent');
   assert.equal(await page.inputValue('dialog [name=track]'),'Design');
   await page.check('dialog [name=consent]');await click('[data-action=studyJoin] button.primary');
   await click('[data-action=studyTry]');await page.waitForSelector('.profile-head');
   await click('.study-bar button');await page.selectOption('dialog [name=outcome]','Partial');
   await page.selectOption('dialog [name=device]','Phone');await page.selectOption('dialog [name=ease]','3');
   await page.fill('dialog [name=note]','Fictional response');await check('study feedback');
   await click('[data-action=studyAnswer] button.primary');await page.waitForSelector('.study-bar:has-text("Response saved")');
   await page.goto(origin+'/app/index.html');await click('.study-bar button');
   assert.equal(await page.inputValue('dialog [name=note]'),'Fictional response');
   await click('.sessions summary');page.once('dialog',d=>d.accept());await click('[data-action=studyLeave]');
   await page.waitForSelector('.study-bar',{state:'detached'});
   await page.goto(origin+'/app/index.html?help=1');
   await page.waitForSelector('dialog [name=topic]');await check('support');
   await click('.sessions summary');await check('account security');
   page.once('dialog',d=>d.accept());await click('[data-action=logoutAll]');await page.waitForSelector('[name=email]');
   await page.goto(origin+'/founder/index.html');
   await page.waitForSelector('#trial-counts strong');await click('#trial-model summary');
   await page.fill('#trial-customers','5');await page.fill('#trial-price','30');
   assert.match(await page.textContent('#trial-estimate'),/150/);await check('plan estimate');
   await click('#study summary:has-text("Private usability")');await page.waitForSelector('#study-notes article');
   await click('#study summary:has-text("Investor summary")');
   assert.doesNotMatch(await page.inputValue('#study-summary'),/Private test note/);
   assert.match(await page.inputValue('#pilot-message'),/#study=sample-invite/);
   await check('study results');await click('#study-toggle');await page.waitForSelector('#study-toggle:has-text("Resume")');
   assert.equal(await page.inputValue('#pilot-message'),'');
   await click('#ticket-list summary');await check('reported content');
   page.once('dialog',d=>d.accept());await click('#ticket-list details button');
   await page.waitForSelector('#ticket-list button:has-text("Restore to discovery")');
   await page.evaluate(()=>{document.querySelector('#dashboard').hidden=false;document.querySelector('#scenario').open=true;});
   await check('founder scenario');
   const observed=page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame()});
   await page.evaluate(()=>{const sender=new BroadcastChannel('sage-session-change');sender.postMessage('changed');sender.close();});
   await observed;await page.waitForSelector('#trial-counts strong');
   console.log('PASS SAGE width '+width);
  }catch(e){console.error('FAIL SAGE width '+width,errors,e.message.slice(0,300));process.exitCode=1;}
  await page.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1;});
