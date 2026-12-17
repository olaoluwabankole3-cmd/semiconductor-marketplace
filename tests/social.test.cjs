const test=require('node:test'),assert=require('node:assert/strict');
const {parse,feeds,wire}=require('../lib/wire.cjs');
const rss=(title,link,time=Date.now()-3600000)=>'<item><title><![CDATA['+title+']]></title><link>'+link+'</link><pubDate>'+new Date(time).toUTCString()+'</pubDate><description>Private test string</description></item>';
test('wire accepts recent publisher metadata, discards ads, off-site links and article bodies',()=>{
 const url='https://www.eetimes.com/test';
 const results=parse(rss('Chip packaging &amp; EDA',url)+rss('CPU','https://www.eetimes.com.fake.org')+rss('chip','javascript:alert(1)')+rss('Sponsored chips',url)+rss('Shopping',url)+rss('NAND',url,1)+rss('CPU',url,Date.now()+1000000),feeds[0]);
 assert.equal(results.length,1);
 assert.equal(results[0].title,'Chip packaging & EDA');
 assert.doesNotMatch(JSON.stringify(results),/Private test/);
});
test('wire deduplicates items and survives one publisher outage',async t=>{
 t.mock.method(global,'fetch',async url=>{
  if(url===feeds[0][1])throw Error();
  return new Response(rss('Chip report',url)+rss('Chip report',url));
 });
 assert.equal((await wire()).length,1);
});
test('demo direct messages stay local and blocking stops new sends',async()=>{
 const window={};
 require('node:vm').runInNewContext(require('node:fs').readFileSync('tour/sample.js','utf8'),{window});
 const call=mode=>window.sampleWorkspace('direct',{id:'rio',mode,message:'Test message'});
 assert.equal((await call('open')).intro,true);
 assert.equal((await call('send')).rows.length,2);
 const inbox=await window.sampleWorkspace('browse',{view:'Inbox',direct:true,offset:0});
 assert.equal(inbox.rows.length,1);
 await call('block');
 await assert.rejects(call('send'));
 await call('unblock');
 assert.equal((await call('send')).rows.length,3);
});
test('chip coverage excludes gaming noise and removes campaign IDs without losing article IDs',()=>{
 const link='https://www.tomshardware.com/story?id=3&utm_source=rss#top';
 const items=parse(['Gaming laptop with Nvidia RTX','AMD GPU save $500','HBM4 packaging plant','TSMC chips on Prime Day'].map(t=>rss(t,link)).join(''),feeds[3]);
 assert.equal(items.length,1);
 assert.equal(items[0].url,'https://www.tomshardware.com/story?id=3');
});
