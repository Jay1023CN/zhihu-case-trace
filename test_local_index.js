"use strict";
const assert = require("node:assert/strict");
const {test} = require("node:test");
require("./local_index.js");
const {urlKey, search, analyze} = globalThis.LocalTrace;
const original = {title:"海岸声学浮标首轮测量", url:"https://example.org/log?station=A", kind:"original",
                  summary:"浮标在南岸连续采集八小时，记录潮汐引起的声压变化。"};
const report = {title:"白湾晨报", url:"https://example.net/dispatch", kind:"report",
                summary:"报道沿用了该浮标的记录（https://example.org/log?station=A&utm_source=news）。"};
const second = {title:"独立测量", url:"https://example.org/log?station=B", kind:"original", summary:original.summary};

test("canonical identity keeps distinct records and unifies Zhihu attribution", () => {
  assert.equal(urlKey("https://www.zhihu.com/tardis/zm/art/123?utm_medium=x#footer"),urlKey("https://zhuanlan.zhihu.com/p/123"));
  assert.equal(urlKey("https://zhihu.com/question/33/answer/44"),urlKey("https://www.zhihu.com/tardis/bd/ans/44"));
  assert.notEqual(urlKey(original.url),urlKey(second.url));
  assert.equal(urlKey("https://a.test/p?b=2&a=1&spm=2"),urlKey("https://a.test/p?a=1&b=2#x"));
  assert.equal(urlKey("https://name:pass@a.test/p"),"");
  assert.equal(urlKey("javascript:alert(1)"),"");
});

test("arbitrary imported report and first-person record form one attributable group", () => {
  const c = analyze("白湾新材料",[original,report,second]);
  assert.deepEqual(c.groups.map(g=>g.documents),[["local-1","local-2"],["local-3"]]);
  assert.deepEqual(c.edges.map(e=>[e.from,e.to,e.relation]),[["local-2","local-1","derived"]]);
  assert.equal(c.stats.documents,3);
  assert.deepEqual(analyze("无证据",[original,{...second,kind:"unknown"}]).edges,[]);
});

test("reciprocal citations and reports with multiple possible sources stay unresolved", () => {
  const multi={...report,refs:[{url:second.url,sourceUrl:"https://example.net/dispatch#n3",evidence:"脚注3"}]};
  const multiple=analyze("多来源",[original,multi,second]);
  assert.deepEqual(multiple.unresolved,["local-2"]);
  assert.deepEqual(multiple.edges.map(e=>e.relation),["reference","reference"]);
  assert.equal(multiple.edges[0].sourceUrl,"https://example.net/dispatch#n3");
  const cycle=analyze("互引",[{...original,refs:[{url:report.url}]},report]);
  assert.deepEqual(cycle.edges.map(e=>e.relation),["reference","reference"]);
  assert.deepEqual(cycle.unresolved,["local-2"]);
});

test("normalized duplicates merge once and preserve explicit references", () => {
  const duplicate={...original,url:original.url+"&utm_medium=other",summary:"记录也提到另一处测站。",refs:[{url:second.url}]};
  const c=analyze("重复网址",[original,duplicate,second]);
  assert.equal(c.documents.length,2);assert.equal(c.edges.length,1);
  assert(c.documents[0].summary.includes("另一处测站"));
  assert.throws(()=>analyze("无效",[{title:"缺少来源",summary:"摘录",url:"data:text/plain,x"}]));
});

test("one-hop search finds opaque link targets and inbound citations without walking chains", () => {
  const third={title:"索引附页",summary:"现场目录",url:"https://example.org/annex"};
  const root={...original,refs:[{url:third.url}]};
  assert.deepEqual(search("白湾晨报",[report,root,third]).map(d=>d.url),[report.url,root.url]);
  assert(search("海岸声学",[report,root,third]).some(d=>d.url===report.url));
});

test("natural-language terms, topic names, identifiers and an honestly empty result", () => {
  const docs=[{...original,title:"Volvo EX30 报告",topic:"白湾读书会",summary:"测量时间为 39.1 秒。"},
              {...second,title:"Volvo EX90 报告",summary:"测量时间为 41.2 秒。"}];
  assert.deepEqual(search("EX30",docs),[docs[0]]);
  assert.deepEqual(search("39.1",docs),[docs[0]]);
  assert.deepEqual(search("请问白湾读书会有哪些资料",docs),[docs[0]]);
  assert.deepEqual(search("有吗？",docs),[]);
  assert.deepEqual(search("复合金属轴瓦铬镍龟裂",docs),[]);
});

test("opening a saved article reaches its references at multiple levels without following a cycle forever", () => {
  const root = {...original, refs: [{url: second.url}]};
  const tail = {...second, refs: [{url: report.url}]};
  assert.deepEqual(LocalTrace.related(report.url, [tail, root, report]).map(doc => doc.url),
                   [report.url, root.url, tail.url]);
  assert.deepEqual(LocalTrace.related("https://missing.example", [root]), []);
});

test("query term cache reflects edited material without discarding the same source identity", () => {
  const editable = {...original, title: "EX30"};
  assert.deepEqual(search("EX30", [editable]), [editable]);
  editable.title = "EX90";
  assert.deepEqual(search("EX30", [editable]), []);
  assert.deepEqual(search("EX90", [editable]), [editable]);
});

test("a supplied full-text record preserves its real URL citation", () => {
  const reportBody = {title:"浮标独立报道",url:report.url,body:"记录地址见 "+original.url,kind:"unknown"};
  const c = analyze("正文来源",[reportBody,original]);
  assert.equal(c.edges.length,1);
  assert.equal(c.edges[0].relation,"reference");
  assert.deepEqual(search("正文原本完全不相干",[reportBody,original]),[]);
  assert.notEqual(c.id,analyze("另一批",[original]).id);
});

test("supplementing a saved source preserves its official identity and keeps pasted evidence on that edge", () => {
  const current = analyze("来源复核", [report, original, second]);
  const [article, primary, existing] = current.documents;
  const pasted = {...second, url:second.url+"&utm_source=note", title:"改写标题", summary:"用户抄录了另一段原文。", kind:"unknown"};
  const {result, records} = LocalTrace.attachSource(current, article.id, pasted);
  const edge = result.edges.at(-1);
  assert.equal(result.documents[2], existing);
  assert.equal(result.groups, current.groups);
  assert.equal(result.stats, current.stats);
  assert.equal(result.edges[0], current.edges[0]);
  assert.deepEqual([edge.from,edge.to,edge.relation,edge.manual,edge.excerpt],
                   [article.id,existing.id,"reference",true,pasted.summary]);
  assert.equal(records[0].refs.at(-1).excerpt, pasted.summary);
  assert.equal(records[1],existing);
  assert.throws(()=>LocalTrace.attachSource(result, article.id, pasted), /已经/);
  assert.throws(()=>LocalTrace.attachSource(result, article.id, {...pasted,url:article.url}), /自己/);
  assert.throws(()=>LocalTrace.attachSource(result, article.id, primary), /已经/);
  const offline = analyze("再打开", result.documents);
  assert.deepEqual(offline.groups,current.groups);
  assert.equal(offline.edges.find(e=>e.manual).excerpt,pasted.summary);
  assert.equal(offline.edges.find(e=>!e.manual).relation,"derived");
  const refreshed = analyze("刷新", [second, report, original]);
  const restored = LocalTrace.restoreSources(refreshed, [records[0]]);
  assert.deepEqual(restored.edges.at(-1),{...edge,from:"local-2",to:"local-1"});
  assert.equal(restored.documents[0].summary,second.summary);
  assert.equal(LocalTrace.restoreSources(restored,records),restored);
});

test("only reachable supplements return after refresh, with stable IDs, and official citations retain priority", () => {
  const first = {...report,kind:"unknown",summary:"报道列出了一个结论。"};
  const current = analyze("联网结果",[first,second]);
  const saved = LocalTrace.attachSource(current,current.documents[0].id,{...original,kind:"unknown"});
  const target = saved.records[1];
  assert.equal(target.kind,"unknown");
  assert.deepEqual(saved.result.unresolved,[...current.unresolved,target.id]);
  assert.equal(saved.result.stats.experiments,current.stats.experiments);
  assert.equal(saved.result.stats.documents,current.stats.documents+1);
  const reordered = analyze("重查",[second,first]);
  const restored = LocalTrace.restoreSources(reordered,saved.records);
  assert.equal(restored.documents.at(-1).id,target.id);
  assert.deepEqual(restored.edges.map(e=>[e.from,e.to]),[["local-2",target.id]]);
  const fresh = analyze("官网已有准确脚注",[{...first,refs:[{url:original.url,evidence:"官方脚注 7"}]},original]);
  assert.equal(LocalTrace.restoreSources(fresh,saved.records),fresh);
  assert.equal(fresh.edges[0].manual,undefined);
  assert.deepEqual(fresh.edges[0].reasons,["官方脚注 7"]);
  const other = analyze("无关检索",[second]);
  assert.equal(LocalTrace.restoreSources(other,saved.records),other);
  const collided = {...current,documents:current.documents.map((doc,i)=>i===1?{...doc,id:target.id}:doc)};
  const again = LocalTrace.attachSource(collided,collided.documents[0].id,original);
  assert.notEqual(again.records[1].id,target.id);
});
