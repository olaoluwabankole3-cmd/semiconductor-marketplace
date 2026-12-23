const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../app/work.js'),'utf8');
const pager=source.slice(source.indexOf('let homePager;'),source.indexOf('async function render(){',source.indexOf('let homePager;')));
test('Home appends member pages once, retains filters and ignores stale responses',async()=>{
 let load,removed=false;
 const rendered=[],calls=[],feedRows=[{id:1}];
 const next={parentElement:{hidden:false},removeAttribute(){},remove(){removed=true}};
 const list={querySelector(){return null},insertAdjacentHTML(where,id){rendered.push(id)},lastElementChild:{}};
 const root={isConnected:true,querySelector(){return list}};
 class Observer{constructor(cb){load=()=>cb([{isIntersecting:true}])}observe(){}disconnect(){}}
 const api=async(action,{offset,personalized})=>{
  assert.equal(action,'browse');assert.equal(personalized,true);calls.push(offset);
  return {rows:[{id:1},{id:offset},{id:offset}],more:true};
 };
 vm.runInNewContext(pager+';continueHome(root,list,feedRows,true,false)',{root,list,view:{querySelector:()=>next},feedRows,filters:{},forYou:()=>true,window:{IntersectionObserver:Observer},IntersectionObserver:Observer,api,card:r=>r.id});
 await load();assert.deepEqual(rendered,[12]);assert.equal(list.lastElementChild.hidden,false);
 next.parentElement.hidden=true;await load();assert.equal(list.lastElementChild.hidden,true);
 root.isConnected=false;await load();assert.deepEqual(rendered,[12,24]);assert.deepEqual(calls,[12,24,36]);assert.equal(removed,false);
});
