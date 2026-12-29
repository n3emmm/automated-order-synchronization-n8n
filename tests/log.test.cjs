const test=require('node:test'), assert=require('node:assert/strict');
const wf=require('../workflow.json');
const params=name=>wf.nodes.find(n=>n.name===name).parameters;
const init=()=>new Function(params('Configuration').jsCode)()[0].json;
const step=new Function('$','$json',params('Apply response').jsCode);
const payload=new Function('$json','return ('+params('Write fixed rows').jsonBody.slice(3,-2)+')');
const orders=require('../fixtures/orders.json');
const headers=['order_id','status','total_minor','currency','updated_at'];
const logHeader=['order_id','field','old_value','new_value','changed_at'];
const rows=[headers,...orders.map(o=>headers.map(k=>String(o[k])))];
const send=(s,b,statusCode=200)=>step(()=>({item:{json:s}}),{statusCode,body:JSON.stringify(b)})[0].json;
const read=(s,r=rows,l=[logHeader])=>send(s,{valueRanges:[{values:r},{values:l}]});
function plan(change={},log=[logHeader],r=rows){
  let s=init();
  for(let i=0;i<250;i+=50){
    const page=orders.slice(i,i+50);
    if(!i)page[0]={...page[0],...change};
    s=send(s,{orders:page,next_cursor:i===200?null:String(i+50)});
  }
  return read(s,r,log);
}
test('unchanged 250 orders do not write',()=>assert.equal(plan().counts.skipped,250));
test('one change, lost response and full replay',()=>{
  let s=plan({status:'shipped'});
  const [order,log]=payload(s).data;
  assert.equal(log.range,"'Change Log'!A2:E2");
  assert.deepEqual(log.values[0].slice(0,4),[orders[0].order_id,'status',orders[0].status,'shipped']);
  const r=[headers,order.values[0],...rows.slice(2)], l=[logHeader,log.values[0]];
  s=read(send(s,{},503),r,l);
  assert.equal(s.op,'done');assert.equal(s.counts.updated,1);assert.equal(s.logged,1);
  assert.equal(plan({status:'shipped'},l,r).counts.skipped,250);
});
test('two changes, fixed retry addresses and same timestamp',()=>{
  let s=plan({status:'shipped',total_minor:99999}),p=payload(s);
  assert.equal(p.data.length,3);
  assert.equal(p.data[2].range,"'Change Log'!A3:E3");
  assert.equal(p.data[2].values[0][1],'total_minor');
  s=read(send(s,{},503));
  assert.deepEqual(payload(s),p);
  assert.equal(send(s,{totalUpdatedRows:3}).logged,2);
});
test('missing audit header and split writes fail closed',()=>{
  assert.equal(plan({},[]).fatal,'invalid_log_header');
  const s=plan({status:'shipped'});
  const r=[headers,s.batch[0].values,...rows.slice(2)];
  assert.equal(read(send(s,{}),r).fatal,'writer_conflict');
});
