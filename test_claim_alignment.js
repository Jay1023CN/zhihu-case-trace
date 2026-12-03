"use strict";
const assert = require("node:assert/strict");
const {test} = require("node:test");
require("./local_index.js");
require("./claim_alignment.js");
const {align,sentences}=globalThis.ClaimAlignment;
const examples=require("./data/cases.json");
const mac=examples.find(c=>c.id==="rdma");
const moon=examples.find(c=>c.id==="lunar");
function fixture(rows) {
  return LocalTrace.analyze("自建材料",rows.map(([title,summary,refs=[]],i)=>({
    title,summary,url:"https://field.example/"+i,refs:refs.map(j=>({url:"https://field.example/"+j,evidence:"文末列明该出处。"}))
  })));
}
function opposing(claim,source) {
  const c=fixture([["当地报道",claim,[1]],["现场数据",source]]);
  return align(c,c.documents[0].id,claim);
}

test("sentence offsets and highlighted substrings come directly from stored text",()=>{
  const stored="  🛰️第一段。\n  A reading of 32.5 tokens/s. Next sentence!";
  const parts=sentences(stored);
  assert.deepEqual(parts.map(p=>p.text),["🛰️第一段。","A reading of 32.5 tokens/s.","Next sentence!"]);
  for(const part of parts) assert.equal(stored.slice(part.start,part.end),part.text);
  const r=align(mac,"ithome","Exo 四节点 325 tokens/s。");
  assert.equal(r.left.origin,"input");assert.equal(r.left.url,null);
  assert.deepEqual(r.path.map(p=>[p.from,p.to]),[["ithome","jeff"]]);
  const origin=mac.documents.find(d=>d.id===r.right.docId)[r.right.origin];
  assert.equal(origin.slice(r.right.start,r.right.start+r.right.text.length),r.right.text);
  const spans=r.right.spans.map(s=>r.right.text.slice(s.start,s.end));
  assert(spans.includes("32.5 tokens/s"));assert(spans.includes("Exo"));assert(spans.includes("四节点"));
  assert(!spans.includes("14.6"));assert.equal(r.status,"changed");
});

test("align within an engine and node configuration before comparing numbers",()=>{
  assert.equal(align(mac,"ithome","Exo 四节点 32.5 tokens/s。").status,"supported");
  assert.equal(align(mac,"ithome","Exo 八节点 32.5 tokens/s。").label,"测量条件不同");
  assert.equal(align(mac,"ithome","Exo 四节点运行 GPT-4，速度为32.5 tokens/s。").status,"uncertain");
  assert.equal(align(mac,"ithome","四节点速度为32.5 tokens/s。").label,"出处有多组读数");
  const other=align(mac,"ithome","llama.cpp 四节点 32.5 tokens/s。");
  assert.equal(other.status,"changed");
  assert(other.right.spans.some(s=>other.right.text.slice(s.start,s.end)==="14.6"));
  assert(!other.right.spans.some(s=>other.right.text.slice(s.start,s.end)==="32.5 tokens/s"));
});

test("a geological age is not eruption duration or proof of an entire sample",()=>{
  assert.equal(align(moon,"ce-nsfc","这次喷发持续了300年。").status,"no_evidence");
  assert.equal(align(moon,"ce-nsfc","这次喷发持续了28.07亿年。").status,"uncertain");
  const range=align(moon,"ce-nsfc","108颗岩屑全部形成于约28.07亿年前。");
  assert.equal(range.status,"uncertain");assert.match(range.right.text,/另一颗/);
});

test("timing units normalize and a qualifier changing into an exact value is visible",()=>{
  const result=opposing("北岸站浮标响应延迟为0.25秒。","北岸站浮标响应延迟为250毫秒。");
  assert.equal(result.status,"supported");
  assert.equal(opposing("南岸站浮标响应延迟为0.25秒。","北岸站浮标响应延迟为250毫秒。").status,"uncertain");
  assert.equal(opposing("北岸站浮标响应延迟至少为250毫秒。","北岸站浮标响应延迟为250毫秒。").status,"changed");
});

test("same percentage with a different metric or no named metric provides no numeric confirmation",()=>{
  const mismatch=opposing("浮标定位成功率为90%。","浮标定位准确率为90%。");
  assert.equal(mismatch.status,"uncertain");
  const unknown=opposing("浮标为90%。","浮标为90%。");
  assert.equal(unknown.status,"uncertain");
  assert.equal(align(mac,"ithome","四节点成功率为32.5%。").status,"no_evidence");
});

test("uncited matches and reciprocal loops cannot manufacture evidence",()=>{
  const c=fixture([["报道","南岸站水深是12米。",[1]],["通讯","原始调查见链接。",[2]],
                   ["勘测表","南岸站水深是10米。",[1]],["无关同题","南岸站水深是12米。"]]);
  const r=align(c,c.documents[0].id,"南岸站水深是12米。");
  assert.equal(r.status,"changed");
  assert.equal(r.right.docId,c.documents[2].id);
  assert.deepEqual(r.path.map(p=>[p.from,p.to]),[["local-1","local-2"],["local-2","local-3"]]);
  const isolated=align(c,c.documents[3].id,"南岸站水深是12米。");
  assert.equal(isolated.status,"no_evidence");assert.equal(isolated.right,null);
});

test("recompute an increase only from two explicitly assigned rates and direction",()=>{
  const first="从 llama.cpp 四节点 14.6 tokens/s 到 Exo 四节点 32.5 tokens/s，速度提升";
  const consistent=align(mac,"ithome",first+"122.6%。");
  assert.equal(consistent.label,"增幅可复算");assert.equal(consistent.calculation.baseline,14.6);
  assert.equal(consistent.calculation.current,32.5);assert.equal(consistent.calculation.calculated.toFixed(2),"122.60");
  assert.equal(align(mac,"ithome",first+"222.6%。").label,"增幅复算不符");
  for(const weak of ["速度提升122.6%。","从14.6 tokens/s到32.5 tokens/s，速度提升122.6%。",
      "从 Exo 单节点 14.6 tokens/s 到 Exo 四节点 32.5 tokens/s，速度提升122.6%。"])
    assert.equal(align(mac,"ithome",weak).calculation,undefined);
});

test("two different readings for one setup, or different models, forbid a computed percentage",()=>{
  const claim="从 llama.cpp 四节点 14.6 tokens/s 到 Exo 四节点 32.5 tokens/s，速度提升122.6%。";
  const ambiguous=opposing(claim,"llama.cpp 四节点14.6 tokens/s，llama.cpp 四节点15.0 tokens/s，Exo 四节点32.5 tokens/s。");
  assert.equal(ambiguous.calculation,undefined);assert.equal(ambiguous.status,"uncertain");
  const models=opposing(claim,"GPT-4 的 llama.cpp 四节点14.6 tokens/s，Qwen 的 Exo 四节点32.5 tokens/s。");
  assert.equal(models.calculation,undefined);assert.notEqual(models.status,"supported");
});

test("a supplied source excerpt is scoped to its manual citation",()=>{
  const claim="北岸站浮标水深为12米。";
  const c=fixture([["观测报道",claim,[]],["现场水文","北岸站浮标水深为10米。"]]);
  const [article,source]=c.documents;
  article.refs=[{url:source.url,manual:true,excerpt:claim}];
  const result=align(c,article.id,claim);
  assert.equal(result.status,"supported");
  assert.equal(result.right.origin,"excerpt");
  assert.equal(result.right.text,claim);
  assert.equal(result.path.at(-1).excerpt,claim);
  assert.equal(source.summary,"北岸站浮标水深为10米。");
});

test("audit prioritizes drift, unresolved scope, missing evidence and supported readings, keeping exact locations",()=>{
  const text="请参见附录。北岸站传感器响应延迟为250毫秒。北岸站浮标水深为12米。北岸站浮标定位成功率为90%。水泵功率为20瓦。";
  const c=fixture([["🛰️监测报道",text,[1,2]],["现场水文","北岸站浮标水深为10米。北岸站传感器响应延迟为0.25秒。"],
    ["定位测评","北岸站浮标定位准确率为90%。"]]);
  const rows=ClaimAlignment.audit(c,"local-1");
  assert.deepEqual(rows.map(r=>r.result.status),["changed","uncertain","no_evidence","supported"]);
  for (const row of rows) {
    assert.equal(row.sentence,text.slice(row.start,row.end));assert.equal(row.origin,"summary");
    assert.equal(row.result.left.start,row.start);assert.deepEqual(row.result,align(c,"local-1",row.sentence));
    if(row.result.right) {
      const right=row.result.right,doc=c.documents.find(d=>d.id===right.docId);
      assert.equal(doc[right.origin].slice(right.start,right.start+right.text.length),right.text);
      assert.equal(row.result.path.at(-1).to,right.docId);
    }
  }
});

test("audit checks body and title without collapsing distinct figures, comparators or assertions after questions",()=>{
  const c=fixture([["北岸站浮标水深为12米","北岸站浮标水深为12米？北岸站浮标水深为12米。",[1]],
    ["测量手记","北岸站浮标水深为10米。"]]);
  c.documents[0].body="北岸站浮标水深为12米。北岸站浮标水深为12.1米。北岸站浮标水深至少为12米。只看链接 https://example.org/88ms 。";
  c.documents[0].title="北岸站浮标水深为14米";
  const rows=ClaimAlignment.audit(c,"local-1");
  assert.equal(rows.length,4);
  assert.deepEqual(rows.map(r=>r.origin),["summary","body","body","title"]);
  for (const row of rows) assert.equal(c.documents[0][row.origin].slice(row.start,row.end),row.sentence);
  assert(rows.some(row=>row.result.label==="限定词变化"));
});

test("a verbatim match cannot hide conflicting cited readings of the same station",()=>{
  const c=fixture([["报道","北岸站浮标水深为12米。",[1,2]],["第一份","北岸站浮标水深为12米。"],["第二份","北岸站浮标水深为15米。"]]);
  const [row]=ClaimAlignment.audit(c,"local-1");
  assert.equal(row.result.status,"uncertain");assert.equal(row.result.label,"多个出处读数不一致");
  assert.equal(row.result.right.docId,"local-2");assert.equal(row.result.alternatives[0].docId,"local-3");
  assert.equal(row.result.alternatives[0].text,"北岸站浮标水深为15米。");
  assert.equal(row.result.alternatives[0].path[0].to,"local-3");
});

test("a long article visits the graph once and keeps distant, near-duplicate observations searchable",()=>{
  const incremental=Array.from({length:80},(_,i)=>"北岸站浮标水深为"+(i+10)+"米。");
  const background=Array.from({length:240},(_,i)=>"背景第"+i+"节介绍岸边植被。").join("");
  const c=fixture([["观察记录",background+incremental.join(""),[1]],["原始记录",background+"北岸站浮标水深为10米。"]]);
  let reads=0;
  for (const d of c.documents) {
    const refs=d.refs;
    Object.defineProperty(d,"refs",{get(){reads++;return refs;}});
  }
  const rows=ClaimAlignment.audit(c,"local-1");
  assert.equal(reads,c.documents.length);assert.equal(rows.length,80);
  assert.equal(rows.filter(row=>row.result.status==="changed").length,79);
  assert.equal(rows.at(-1).sentence,incremental[0]);assert.equal(rows[0].start,background.length+incremental[0].length);
});

test("an article containing only navigation and non-assertive questions yields an empty audit",()=>{
  const c=fixture([["没有数值标注","参见目录。北岸站水深是12米吗？请看 https://example.org/19ms 。"]]);
  assert.deepEqual(ClaimAlignment.audit(c,"local-1"),[]);
});

test("5080 regression keeps SUPER and FE as separate denominator readings",()=>{
  const source={title:"影驰 RTX 5080 HOF Extreme 测试",url:"https://field.example/5080",
    summary:"DeepSeek-R1 14B 测试中，这张卡生成速度为72.39 tokens/s，RTX 4080 SUPER为59.7 tokens/s，RTX 4080 FE为57.48 tokens/s。"};
  const article={title:"临时核对输入",url:"https://field.example/review",summary:"测试出处见 "+source.url};
  const c=LocalTrace.analyze("分母回归",[article,source]);
  const check=(kind,value,percent)=>align(c,c.documents[0].id,
    `从 RTX 4080 ${kind} 的 ${value} tokens/s 到 RTX 5080 的 72.39 tokens/s，速度提升${percent}%。`);
  for(const [kind,value,percent] of [["SUPER",59.7,21.26],["FE",57.48,25.94]]){
    const r=check(kind,value,percent);
    assert.equal(r.status,"supported");
    assert.equal(r.calculation.calculated.toFixed(2),String(percent));
    assert.deepEqual(r.calculation.alternatives.map(option=>option.baseline).sort(),[57.48,59.7]);
  }
  assert.equal(check("SUPER",59.7,25.94).label,"增幅复算不符");
  assert.equal(check("FE",57.48,21.26).label,"增幅复算不符");
  assert.equal(check("SUPER",57.48,25.94).label,"基准读数冲突");
  assert.equal(check("FE",59.7,21.26).label,"基准读数冲突");
  assert.equal(check("",59.7,21.26).status,"uncertain");
});

test("a single common benchmark reading does not mark a passage as repeated",()=>{
  const title="某型号公开测试";
  const docs=[
    {title,id:"a",summary:"DeepSeek-R1 14B 下生成速度为72.39 tokens/s，响应延迟为127毫秒。"},
    {title,id:"b",summary:"DeepSeek-R1 14B 下生成速度为72.39 tokens/s，响应延迟为95毫秒。"},
    {title,id:"c",summary:"DeepSeek-R1 14B 下生成速度为72.39 tokens/s，响应延迟为127毫秒。"}
  ];
  const matches=ClaimAlignment.benchmarkRepeats({documents:docs});
  assert.deepEqual(matches.map(x=>[x.left.docId,x.right.docId]),[["a","c"]]);
  assert.deepEqual(ClaimAlignment.benchmarkRepeats({documents:docs,publicationGroups:[["a","c"]]}),[]);
});
