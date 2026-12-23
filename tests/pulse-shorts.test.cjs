const test=require('node:test'),assert=require('node:assert/strict');
const {parseShorts}=require('../lib/pulse-shorts.cjs');
const {mix}=require('../lib/pulse.cjs');
const now=Date.parse('2026-12-23T19:00:00Z');
const channel={name:'ElectroBOOM',id:'UCJ0-OtVpF0wOKEqT2Z1HEtA',limit:12};
const id='3a5b81f0abc';
const url='https://www.youtube.com/watch?v='+id;
function entry({href='https://www.youtube.com/shorts/'+id,author=channel.id,title='This circuit makes a ridiculous noise #electronics #funny',date='2026-12-22'}={}){
 return '<entry><yt:videoId>'+id+'</yt:videoId><yt:channelId>'+author+'</yt:channelId><title>'+title+
 '</title><published>'+date+'</published><link rel="alternate" href="'+href+'"/></entry>';
}
test('Shorts require a matching creator and a verified Shorts URL',()=>{
 const rows=parseShorts(entry()+entry({href:url})+entry({author:'unknown'})+entry({title:'Sponsored electronics review'})+entry({title:'My vacation recap'}),channel,now);
 assert.equal(rows.length,1);
 assert.equal(rows[0].url,url);
 assert.equal(rows[0].title,'This circuit makes a ridiculous noise');
 assert.equal(rows[0].short,true);
 assert.equal(rows[0].portrait,true);
});
test('Pulse inserts Shorts alongside regular videos without showing the same upload twice',()=>{
 const [short]=parseShorts(entry(),channel,now);
 const other=Array.from({length:5},(_,i)=>({...short,short:false,portrait:false,url:'https://videos.test/'+i,title:'Video '+i}));
 const result=mix([...other,{...short,short:false,portrait:false},short]);
 assert.equal(result.length,6);
 assert.equal(result.findIndex(x=>x.short),1);
 assert.equal(result.find(x=>x.url===url).portrait,true);
});
