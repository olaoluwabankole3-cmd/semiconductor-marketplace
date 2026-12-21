const test=require('node:test'),assert=require('node:assert/strict');
const {story}=require('../lib/editorial.cjs');
const base={channel:'Engineering',audience:'Verify',title:'Example post',body:'A short technical discussion.'};
test('editorial stories never accept author identity or audience overrides',()=>{
 const item=story({...base,author:'unknown',featured:'true'});
 assert.equal(item.author,undefined);
 assert.equal(item.featured,false);
 for(const bad of [{channel:'Member'},{audience:'admin'},{source:'javascript:alert(1)'},{source:'https://other@host.org'}])assert.throws(()=>story({...base,...bad}));
});
