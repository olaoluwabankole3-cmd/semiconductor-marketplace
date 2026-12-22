const test=require('node:test'),assert=require('node:assert/strict');
const {extract,mix,sources}=require('../lib/pulse.cjs');
const now=Date.parse('2026-12-22');
test('Pulse accepts only valid channel IDs and relevant, recent video titles',()=>{
 const entry=(id,title='Chip fabrication',date='2026-12-21')=>'<entry><title>'+title+'</title><published>'+date+'</published><yt:videoId>'+id+'</yt:videoId></entry>';
 const rows=extract(entry('abc45678901')+entry('bad?x=y')+entry('12345678901','Company party')+entry('abcdefghijk','Chip design','2027-01-01'),sources[6],now);
 assert.equal(rows.length,1);
 assert.equal(rows[0].url,'https://www.youtube.com/watch?v=abc45678901');
});
test('Pulse identifies preprints and rejects off-site URLs',()=>{
 const xml='<pubDate>2026-12-21</pubDate><item><title>HBM memory</title><link>https://arxiv.org/abs/2612.12345</link></item>';
 assert.equal(extract(xml,sources[5],now)[0].topic,'Preprint');
 assert.deepEqual(extract(xml.replace('arxiv.org','arxiv.org.invalid'),sources[5],now),[]);
});
test('Pulse mixes formats and deduplicates titles and URLs',()=>{
 const rows=['Research','News','Video'].map(kind=>({title:kind,url:kind,kind,date:'2026-12-01'}));
 assert.deepEqual(mix([...rows,{...rows[0],title:'Another title'},{...rows[1],title:'NEWS!',url:'copy'}]).map(x=>x.kind),['News','Video','Research']);
});
