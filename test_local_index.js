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

const pubBase = "https://fixture.invalid/";
const pubDoc = (name, kind, summary, refs = []) => ({
  name, title: "共同的合成发布版本标题", url: pubBase + name, kind, summary,
  refs: refs.map(ref => typeof ref === "string" ? {url: pubBase + ref, evidence: "合成出处 " + ref,
    sourceUrl: pubBase + "notes#" + ref} : ref)
});
const pubShared = "这份完全相同的合成摘录用于核对发布版本关系，并不证明测量来源唯一。".repeat(8);
const pubNames = (result, ids) => ids.map(id => result.documents.find(doc => doc.id === id).name).sort();
const pubGroups = c => c.groups.map(g => pubNames(c, g.documents)).sort((a,b)=>a.join().localeCompare(b.join()));
const pubVersions = c => c.publicationGroups.map(g => pubNames(c,g)).sort((a,b)=>a.join().localeCompare(b.join()));
const pubUnresolved = c => pubNames(c,c.unresolved);
function pubEdge(c, from, to, relation) {
  return c.edges.find(e=>c.documents.find(d=>d.id===e.from).name===from &&
    c.documents.find(d=>d.id===e.to).name===to && e.relation===relation);
}

test("same publication fingerprint cannot force a multiple-source report into an experiment", () => {
  const a=pubDoc("a","original",pubShared);
  const b=pubDoc("b","original","另一个独立来源的不同摘录");
  for (const kind of ["report","mirror","repost"]) {
    const r=pubDoc("r",kind,pubShared,["a","b"]);
    for (const rows of [[a,r],[r,a],[a,b,r]]) {
      const c=analyze("合成多目标同稿",rows);
      assert.deepEqual(pubGroups(c),rows.includes(b)?[["a"],["b"]]:[["a"]]);
      assert.deepEqual(pubUnresolved(c),["r"]);
      assert.deepEqual(pubVersions(c),[["a","r"]],"publication relationship remains visible");
      const source=pubEdge(c,"r","a","reference");
      assert.equal(source?.sourceUrl,pubBase+"notes#a");
      assert.deepEqual(source?.reasons,["合成出处 a"]);
      if(rows.includes(b))assert.equal(pubEdge(c,"r","b","reference")?.sourceUrl,pubBase+"notes#b");
      assert.equal(c.stats.experiments,rows.includes(b)?2:1);
      assert.equal(c.stats.unresolved,1);
    }
  }
});

test("a multi-source identical-publication bridge cannot merge independent originals", () => {
  // All titles match. A and B are below the duplicate threshold, but each overlaps
  // R above it; publication graph transitivity alone cannot join their experiments.
  const chunk=(start,n)=>Array.from({length:n},(_,i)=>String.fromCodePoint(start+i)).join("");
  const base=chunk(0x4e00,70),left=chunk(0x5100,25),right=chunk(0x5200,25);
  const a=pubDoc("a","original",base+left), b=pubDoc("b","original",base+right);
  const r=pubDoc("r","report",base+left+right,["a","b"]);
  const alone=analyze("独立基线",[a,b]);
  assert.deepEqual(pubVersions(alone),[]);assert.deepEqual(pubGroups(alone),[["a"],["b"]]);
  for(const rows of [[a,r,b],[b,a,r],[r,b,a]]){
    const c=analyze("桥接多目标",rows);
    assert.deepEqual(pubVersions(c),[["a","b","r"]],"same-publication graph is retained");
    assert.deepEqual(pubGroups(c),[["a"],["b"]]);assert.deepEqual(pubUnresolved(c),["r"]);
    assert(pubEdge(c,"r","a","reference"));assert(pubEdge(c,"r","b","reference"));
  }
});

test("an eligible identical publication remains grouped around a blocked report", () => {
  const a=pubDoc("a","original",pubShared);
  const r=pubDoc("r","report",pubShared,["a","missing"]);
  const s=pubDoc("s","mirror",pubShared,["a"]);
  const c=analyze("同稿局部隔离",[a,r,s]);
  assert.deepEqual(pubVersions(c),[["a","r","s"]]);
  assert.deepEqual(pubGroups(c),[["a","s"]]);
  assert.deepEqual(pubUnresolved(c),["r"]);
  assert(pubEdge(c,"s","a","duplicate"));
  assert(pubEdge(c,"r","a","reference"));
});

test("unique canonical citation, duplicate and self links, and manual note retain ordinary grouping", () => {
  const a=pubDoc("a","original",pubShared);
  const r=pubDoc("r","mirror",pubShared,[
    "a",{url:pubBase+"a?utm_medium=x",evidence:"同址追踪参数"},
    {url:pubBase+"r?spm=self",evidence:"自身链接"},
    {url:pubBase+"manual",manual:true,excerpt:"人工补录",evidence:"仅提示"}]);
  const manual=pubDoc("manual","original","独立材料的不同正文");
  const c=analyze("唯一出处",[a,r,manual]);
  assert.deepEqual(pubGroups(c),[["a","r"],["manual"]]);
  assert.deepEqual(pubUnresolved(c),[]);
  assert.deepEqual(pubVersions(c),[["a","r"]]);
  assert.equal(pubEdge(c,"r","manual","reference")?.manual,true);
  assert.equal(pubEdge(c,"r","a","duplicate")?.reasons[0],"合成出处 a");
});

test("two normal originals sharing an identical publication still form one non-unique-root group", () => {
  const a=pubDoc("a","original",pubShared),b=pubDoc("b","original",pubShared);
  const c=analyze("正常同稿",[a,b]);
  assert.deepEqual(pubGroups(c),[["a","b"]]);
  assert.deepEqual(pubVersions(c),[["a","b"]]);
  assert.equal(c.groups[0].rootId,null);
  assert.deepEqual(pubUnresolved(c),[]);
});

test("unrelated unknown or no-original publication behavior remains unchanged", () => {
  const a=pubDoc("a","original",pubShared),u=pubDoc("u","unknown",pubShared,["a","missing"]);
  const c=analyze("未指定类型",[a,u]);
  assert.deepEqual(pubGroups(c),[["a","u"]],"outside this report/mirror/repost scope");
  assert.deepEqual(pubVersions(c),[["a","u"]]);
  const r=pubDoc("r","report",pubShared,["missing","other"]);
  const s=pubDoc("s","report",pubShared,["missing"]);
  const noOriginal=analyze("无原始来源",[r,s]);
  assert.deepEqual(pubGroups(noOriginal),[]);
  assert.deepEqual(pubVersions(noOriginal),[["r","s"]]);
  assert.deepEqual(pubUnresolved(noOriginal),["r","s"]);
});

test("explicit single-source descendants of an ambiguous same-publication report remain unresolved", () => {
  const a=pubDoc("a","original",pubShared);
  const r=pubDoc("r","report",pubShared,["a","missing"]);
  const s=pubDoc("s","mirror",pubShared,["r"]);
  const t=pubDoc("t","repost",pubShared,["s"]);
  const positive=pubDoc("positive","report",pubShared,["a"]);
  // Give the manually supplemented report the same publication text, but no automatic citation.
  const manual=pubDoc("manual","report",pubShared,[{url:r.url,manual:true,evidence:"人工出处，不是已核实引用"}]);
  const originalOther=pubDoc("z","original","另一原始测量的不同正文",["r"]);
  for(const rows of [[a,r,s,t,positive,manual,originalOther],[t,manual,s,r,originalOther,positive,a]]){
    const c=analyze("明确单源歧义传递",rows);
    assert.deepEqual(pubGroups(c),[["a","manual","positive"],["z"]]);
    assert.deepEqual(pubUnresolved(c),["r","s","t"]);
    assert.deepEqual(pubVersions(c),[["a","manual","positive","r","s","t"]]);
    assert(pubEdge(c,"r","a","reference"));
    assert(pubEdge(c,"s","r","reference"));
    assert(pubEdge(c,"t","s","reference"));
    assert.equal(pubEdge(c,"manual","r","reference")?.manual,true);
    assert(pubEdge(c,"positive","a","derived"));
    assert(pubEdge(c,"z","r","reference"));
  }
});
