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
