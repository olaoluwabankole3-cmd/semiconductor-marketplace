const test=require('node:test'),assert=require('node:assert/strict');
const {clean}=require('../lib/member-setup.cjs');
const details={first:'Ada',last:'Test',name:'Ada T',role:'Student',birth:'2000-02-29',skills:'FPGA',headline:'Learning logic',handle:'Ada_T',interests:['learn','network','learn','unknown'],password:'discard',email:'test@example.invalid'};
test('setup keeps personal answers private and discards credentials',()=>{
 const draft=clean(details,false);
 assert.equal(draft.password,undefined);
 assert.equal(draft.email,undefined);
 const result=clean(draft,true);
 assert.deepEqual(result.settings.interests,['learn','network']);
 assert.equal(result.handle,'ada_t');
 assert.equal(result.profile.goal,'Learn');
 for(const key of ['birth','first','last','interests','email','password'])assert.equal(result.profile[key],undefined);
});
test('setup validates calendar dates, handles and links before publishing',()=>{
 for(const change of [{birth:'2001-02-29'},{birth:'2999-01-01'},{handle:'admin'},{website:'http://example.invalid'},{interests:[]}])assert.throws(()=>clean({...details,...change},true));
 assert.equal(clean({...details,birth:''},true).settings.birth,'');
});
