const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const docs=new Map();
function collection(path){return {doc:id=>({path:path+'/'+id,collection:name=>collection(path+'/'+id+'/'+name)}),where:(key,op,value)=>({path,key,value})};}
const tx={
  async get(ref){
    if(ref.key)return {docs:[...docs].filter(([key,item])=>key.startsWith(ref.path+'/')&&item[ref.key]===ref.value).map(([,item])=>({data:()=>item}))};
    return {data:()=>docs.get(ref.path),exists:docs.has(ref.path)};
  },
  set:(ref,value)=>docs.set(ref.path,value),
  update:(ref,value)=>docs.set(ref.path,{...docs.get(ref.path),...value})
};
const db={collection,runTransaction:callback=>callback(tx)};
const context={exports:{},require:name=>name.endsWith('/https')?{onCall:(_,fn)=>fn,HttpsError:class extends Error{constructor(code,msg){super(msg)}}}:name.endsWith('/app')?{initializeApp(){}}:{getFirestore:()=>db}};
vm.runInNewContext(fs.readFileSync(__dirname+'/index.js','utf8'),context);
const call=(uid,applicationId,action)=>context.exports.updateBooking({auth:{uid},data:{applicationId,action}});
const stamp=minutes=>({toMillis:()=>base+minutes*60000});
const base=Date.now()+86400000;
(async()=>{
  for(const [id,owner,start,end] of [['a','hr1',0,60],['b','hr2',30,90],['c','hr1',60,120]]){
    docs.set('profiles/'+owner,{role:'employer'});
    docs.set('shifts/'+id,{owner,start:stamp(start),end:stamp(end),capacity:1,filled:0});
    docs.set('applications/'+id,{student:'student',owner,shiftId:id,status:'Pending'});
  }
  await assert.rejects(call('hr2','a','confirm'),/own company/);
  await call('hr1','a','confirm');
  await assert.rejects(call('hr2','b','confirm'),/already has/);
  await call('hr1','c','confirm');
  await assert.rejects(call('other','a','cancel'),/own application/);
  await call('student','a','cancel');
  await call('student','a','cancel');
  assert.equal(docs.get('shifts/a').filled,0);
  assert.equal(docs.get('applications/a').status,'Cancelled');
  console.log('Booking transition tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
