"""Run the generated request expressions against loopback without n8n."""
import subprocess, sys, threading
from pathlib import Path
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root))
from mock import Lab
lab = Lab()
threading.Thread(target=lab.serve_forever, daemon=True).start()

def run():
    subprocess.run(['node', '-e', """
const graph = require('./workflow.json');
const params = name => graph.nodes.find(n=>n.name===name).parameters;
const evaluate = (expr,s) => new Function('$json','return ('+expr.slice(3,-2)+')')(s);
const transition = new Function('$','$json',params('Apply response').jsCode);
(async()=>{
  let s = new Function(params('Configuration').jsCode)()[0].json;
  for(let i=0;i<100 && s.op!=='done';i++){
    const p=params({page:'Fetch page',index:'Read Orders',verify:'Read Orders',write:'Write fixed rows'}[s.op]);
    const opts={method:p.method};
    if(p.sendBody) opts.body=JSON.stringify(evaluate(p.jsonBody,s));
    let result;
    try {
      const r=await fetch(evaluate(p.url,s),opts);
      result={statusCode:r.status,body:await r.text()};
    } catch(e) {result={};}
    s=transition(()=>({item:{json:s}}),result)[0].json;
  }
  if(s.op!=='done'||s.fatal||s.errors.length)throw Error(s.fatal||JSON.stringify(s.errors));
  console.log(s.counts,'logged',s.logged);
})();
"""], cwd=root,check=True,timeout=20)

try:
    run()
    assert len(lab.rows)==251 and len(lab.log)==1
    lab.orders[0].update(status='shipped',total_minor=300)
    lab.faults['write']=[503,'drop_after_commit']
    run()
    assert lab.rows[1][1:3]==['shipped','300']
    assert [row[:4] for row in lab.log[1:]]==[
        ['ORD-0001','status','paid','shipped'],
        ['ORD-0001','total_minor','120','300']]
    lab.calls.clear()
    run()
    assert len(lab.log)==3 and not any(op=='write' for op,_ in lab.calls)
finally:
    lab.shutdown()
    lab.server_close()
