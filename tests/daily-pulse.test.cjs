const test=require('node:test'),assert=require('node:assert/strict');
const {channels,parseVideos}=require('../lib/video-sources.cjs');
const {mix,jobs}=require('../lib/pulse.cjs');
const {valid}=require('../lib/engagement.cjs');
const now=Date.parse('2026-12-23'),oneDay=86400000;
test('public video source checks reject unexpected accounts, embeds and dates',()=>{
 const c=channels.find(x=>x.platform==='Dailymotion');
 const v={id:'xc7n86q',allow_embed:true,owner:'xm13vs',duration:68,created_time:now/1000,title:'Robotics in the fab'};
 const list=[{}, {id:'x/../../'},{owner:'other'},{created_time:now/1000+1},{allow_embed:false},{title:'A surprise party'},{created_time:1}].map(x=>({...v,...x}));
 const r=parseVideos({list},c,()=>false,now);assert.equal(r.length,1);assert(valid('p:'+r[0].url));
});
test('federated video URLs stay on the chosen public platforms',()=>{
 const c=channels.find(x=>x.platform==='PeerTube');
 const x={name:'Robotics and AI',privacy:{id:1},nsfw:false,channel:{name:c.channel},uuid:'ce608bcf-7efe-4cea-b79c-60302f84d869',publishedAt:new Date(now)};
 const r=parseVideos({data:[x,{...x,nsfw:true},{...x,privacy:{id:2}},{...x,isLocal:false}]},c,()=>true,now);
 assert.equal(r.length,1);assert(valid('p:'+r[0].url));
 assert(!valid('p:'+r[0].url.replace(c.host,c.host+'.invalid')));
 const did='did:plc:3ori47h6ct6hi3b6oahn73lj';
 const post={author:{handle:channels[0].actor,did},uri:'at://'+did+'/app.bsky.feed.post/3n3cyadta4q2o',record:{text:'A new AI processor',createdAt:new Date(now)},embed:{$type:'app.bsky.embed.video#view'}};
 const b=parseVideos({feed:[{post},{post,reason:{}},{post:{...post,labels:[1]}},{post:{...post,author:{did,handle:'wrong'}}}]},channels[0],()=>true,now);
 assert.equal(b.length,1);assert(valid('p:'+b[0].url));assert(!valid('p:'+b[0].url+'?x'));
});
test('distinct platforms take turns and syndicated copies collapse',()=>{
 const rows=['YouTube','YouTube','Bluesky','PeerTube'].map((topic,i)=>({topic,kind:'Video',title:'Story '+i,url:'url'+i,source:'channel'+i,date:new Date(now-i).toISOString()}));
 assert.deepEqual(mix([...rows,{...rows[0],url:'other',title:'Story 0!'}]).map(x=>x.topic),['YouTube','Bluesky','PeerTube','YouTube']);
});
test('scheduled refresh keeps an edition on outage and counts only newly published items',async()=>{
 const {refresh}=await import('../workers/pulse.mjs');
 assert.equal(jobs.length,28);
 const db=new Map(),store={get:async()=>db,put:async(k,v)=>db.set(k,JSON.parse(v))};
 const key='source:'+jobs[0].name;
 const item={title:'New chip',url:'a',date:new Date(now).toISOString(),kind:'News'};
 db.set(key,{checked:item.date,items:[item]});
 await refresh(store,35,now);assert.equal(db.get('edition-v1').added,1);
 await refresh(store,35,now);assert.equal(db.get('edition-v1').added,0);
 await assert.rejects(refresh(store,35,now+oneDay));
 assert.equal(db.get('edition-v1').items[0].url,'a');
 const date=new Date(now+oneDay).toISOString();
 db.set(key,{checked:date,items:[item,{...item,date,title:'Next chip',url:'b'}]});
 await refresh(store,35,now+oneDay);
 assert.equal(db.get('edition-v1').items[0].url,'b');assert.equal(db.get('edition-v1').added,1);
});
