"use strict";
const byId = id => document.getElementById(id);
const el = (tag, cls, content) => {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (content !== undefined && content !== null) element.textContent = String(content);
  return element;
};
const line = (parent, cls, txt) => parent.appendChild(el("p", cls, txt));
const textValue = v => Array.isArray(v) ? v.map(textValue).join("、") : v && typeof v === "object" ? Object.entries(v).map(([k,x]) => k+"："+textValue(x)).join("；") : String(v ?? "");
const safeURL = raw => {try {const u = new URL(raw); return ["https:","http:"].includes(u.protocol) ? u.href : null;} catch {return null;}};
const percent = v => Number.isFinite(v) ? new Intl.NumberFormat("zh-CN",{style:"percent",maximumFractionDigits:1}).format(v) : "—";
const state = {data:null,case:null,doc:null,view:"groups"};
const labels = {firsthand:"第一手自述",primary:"原始记录",original:"第一手自述",mirror:"同稿重发",secondary:"二手材料",report:"报道",repost:"转载",reference:"引用",unknown:"未确认",derived:"转述",duplicate:"同稿",similar:"相似话题",independent:"独立记录", independent_claim:"自述实测",excerpt:"摘录"};
const factLabels = {hardware:"设备",gpu:"显卡",model:"模型",models:"模型",device:"设备",memory:"内存",ram:"内存",vram:"显存",version:"版本",tool:"工具",price:"价格",duration:"时长",metric:"指标",result:"观察结果",settings:"条件",task:"任务",prompt:"提问",measurement:"测量",source:"来源",method:"方法",benchmark:"基准",software:"软件",context:"上下文",sourceTitle:"引用标题"};
function pickDoc(id,nav=false){
  const d=state.case.documents.find(x=>x.id===id); if(!d)return;
  state.doc=d;
  for(const b of byId("graph").querySelectorAll("[data-doc]"))b.setAttribute("aria-pressed",String(b.dataset.doc===String(id)));
  renderDetail();if(nav && matchMedia("(max-width:650px)").matches){const p=byId("inspector");p.focus({preventScroll:true});p.scrollIntoView({block:"start"});}
}
function meta(container,items){const values=items.filter(v=>v!==undefined&&v!==null&&v!=="");values.forEach((v,i)=>container.append(el("span","",(i?"· ":"")+v)));}
function docButton(d){
 const b=el("button","doc");b.type="button";b.dataset.doc=String(d.id);b.setAttribute("aria-pressed",String(state.doc?.id===d.id));b.setAttribute("aria-controls","detail");
 const m=el("span","row-meta");meta(m,[d.platform,d.date,labels[d.kind]||(d.kind && /[\u3400-\u9fff]/u.test(d.kind)?d.kind:"")]);b.append(m,el("strong","",d.title));b.addEventListener("click",()=>pickDoc(d.id,true));return b;
}
function renderGraph(){
 const c=state.case,root=byId("graph");root.replaceChildren();
 byId("group-view").setAttribute("aria-pressed",String(state.view==="groups"));byId("list-view").setAttribute("aria-pressed",String(state.view==="list"));
 const map=new Map(c.documents.map(d=>[d.id,d]));
 if(state.view==="list"){const rows=el("div","rows");for(const d of c.documents)rows.append(docButton(d));root.append(rows);return;}
 const shown=new Set();
 function cluster(title,docs,unresolved=false){
  if(!docs.length)return;
  const g=el("section","cluster"+(unresolved?" unresolved":""));const h=el("h4","cluster-title",title);h.append(el("small","muted",docs.length+" 篇"));g.append(h);const rows=el("div","rows");docs.forEach(d=>rows.append(docButton(d)));g.append(rows);root.append(g);
 }
 c.groups.forEach((g,i)=>{const docs=g.documents.map(id=>map.get(id)).filter(Boolean);docs.forEach(d=>shown.add(d.id));cluster("来源组 "+(i+1),docs);});
 cluster("尚未归组",c.documents.filter(d=>!shown.has(d.id)),true);
 if(!root.children.length)line(root,"empty","这组案例暂未收录文章。");
}
function renderDetail(){
 const {case:c,doc:d}=state;const root=byId("detail");root.replaceChildren();if(!d){line(root,"note","暂无可查看材料。");return;}
 const m=el("div","detail-meta");meta(m,[d.platform,d.author,d.date]);root.append(m,el("h4","",d.title));line(root,"",d.summary);
 const url=safeURL(d.url);if(url){const a=el("a","source-link","查看原文 ↗");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label","在新标签页查看原文："+d.title);root.append(a);}
 const facts=Object.entries(d.facts||{}).filter(([,v])=>textValue(v)!=="");if(facts.length){root.append(el("div","subhead","可复核的细节"));const dl=el("dl","facts");for(const [k,v] of facts)dl.append(el("dt","",factLabels[k]||k),el("dd","",textValue(v)));root.append(dl);}
 const related=c.edges.filter(e=>e.from===d.id||e.to===d.id);
 root.append(el("div","subhead","与其他文章的关系"));
 if(!related.length){line(root,"note","没有足够依据与其他文章建立关系。未连线不等于已证实独立。");return;}
 related.forEach(e=>{const other=c.documents.find(x=>x.id===(e.from===d.id?e.to:e.from));if(!other)return;
 const box=el("div","finding");const relation=e.relation==="derived"?(e.from===d.id?"本文引用了该材料":"该材料引用了本文"):(e.label||labels[e.relation]||"关联材料");box.append(el("strong","",relation));const lst=el("ul");for(const reason of e.reasons||[])lst.append(el("li","",textValue(reason)));box.append(lst);const b=el("button","jump","对照："+other.title);b.type="button";b.addEventListener("click",()=>{pickDoc(other.id);byId("inspector").focus({preventScroll:true});});box.append(b);root.append(box);});
}
function renderCase(i){
 const c=state.data.cases[i];state.case=c;state.doc=c.documents[0]||null;byId("cases").selectedIndex=i;byId("case-title").textContent=c.title;byId("description").textContent=c.description||"";byId("case-note").textContent=c.caseNote||"来源分组不验证实测报告的真实性，也不证明测试结果可复现。";byId("boundary").open=false;
 const counts=byId("counts");counts.replaceChildren();
 for(const [label,value,emph] of [["篇公开材料",c.stats.documents,false],["组可追溯记录",c.stats.experiments,true],["篇待确认",c.stats.unresolved,false]]){
 if(typeof value!=="number")continue;const row=el("span","count"+(emph?" emph":""));row.append(el("strong","",value),el("span","",label));counts.append(row);}
 renderGraph();renderDetail();
}
function renderEvaluation(v){
 const p=byId("metrics");p.replaceChildren();if(!v){line(p,"note","尚无评估结果。");return;}
 const wrap=el("div","table-wrap"),table=el("table","result-table");table.append(el("caption","",v.pairs+" 对有标签的材料 · 同源 "+v.positive+" 对 / 非同源 "+v.negative+" 对"));const head=el("thead"),h=el("tr");for(const title of ["判断方法","查准率","召回率","F1","误合并","漏合并"]){const cell=el("th","",title);cell.scope="col";h.append(cell);}head.append(h);table.append(head);const body=el("tbody");
 for(const [name,x] of [["基线",v.baseline],["溯源算法",v.engine]]){if(!x)continue;const r=el("tr");const rowhead=el("th","",name);rowhead.scope="row";r.append(rowhead);for(const value of [percent(x.precision),percent(x.recall),percent(x.f1),x.fp,x.fn])r.append(el("td","",value??"—"));body.append(r);}table.append(body);wrap.append(table);p.append(wrap);
 const expl=el("details");expl.append(el("summary","","怎么看这些数字？"));line(expl,"note","查准率：被判成同源的文章对里，多少确实同源。召回率：已标为同源的文章对里，系统找回了多少。F1 综合两者。误合并和漏合并均按文章对计，不是实验组数。");p.append(expl);
 const list=el("ul","method-notes");for(const n of v.notes||[])list.append(el("li","",textValue(n)));p.append(list);
}
const importDialog=byId("import-dialog"),fields=byId("import-rows");
function sourceForm(initial={}){
 const card=el("section","input-source");const h=el("div","row-heading"),name=el("h4");const remove=el("button","","移除");remove.type="button";remove.addEventListener("click",()=>{card.remove();renumber();});h.append(name,remove);card.append(h);const grid=el("div","fields");
 for(const [k,l,t,wide] of [["title","文章标题","input",true],["url","公开来源网址（https）","input",true],["kind","材料性质","select",false],["author","作者（选填）","input",false],["summary","原文摘录或准确摘要","textarea",true]]){
 const label=el("label","field"+(wide?" wide":""),l);const input=el(t);input.name=k;
 if(k==="kind"){for(const [code,val] of [["unknown","暂不确定"],["original","第一手实测自述"],["report","转述或报道"],["repost","同稿转载"]]){const o=el("option","",val);o.value=code;input.append(o);}}
 else if(k==="url"){input.type="url";input.pattern="https://.+";input.placeholder="https://…";input.maxLength=1000;}else input.maxLength=k==="summary"?5000:k==="author"?100:200;
 input.required=k!=="author" && k!=="kind";input.value=initial[k]??(k==="kind"?"unknown":"");label.append(input);grid.append(label);}
 card.append(grid);fields.append(card);renumber();
}
function renumber(){const rows=[...fields.children];rows.forEach((c,i)=>{c.querySelector("h4").textContent="材料 "+(i+1);c.querySelector("button").hidden=rows.length<=2;});byId("add-source").disabled=rows.length>=8;}
async function setupSearch(){
 const box=byId("official-search"), button=byId("official-search-run"), input=byId("official-query"), status=byId("official-search-status");
 try{const response=await fetch("./api/search/status");if(!response.ok)return;box.hidden=false;
 const {enabled}=await response.json();
 if(!enabled){input.disabled=true;button.disabled=true;status.textContent="未配置知乎搜索密钥，仍可手动导入公开材料。";return;}
 button.onclick=async()=>{const q=input.value.trim();if(q.length<2){status.textContent="至少输入两个字。";return;}button.disabled=true;status.textContent="正在读取知乎公开摘要…";
 try{const r=await fetch("./api/search?q="+encodeURIComponent(q));const j=await r.json();if(!r.ok)throw new Error(j.error);if(j.documents.length<2){status.textContent="候选不足两条，请换一个更具体的查询。";return;}
 fields.replaceChildren();j.documents.slice(0,6).forEach(sourceForm);byId("import-title").value=q;
 status.textContent="已填入 "+fields.children.length+" 条。摘要不是全文，请核对第一手记录和引用。";
 }catch(err){status.textContent=err.message;}finally{button.disabled=false;}};
 }catch{}
}
function setupImport(){
 if(location.protocol==="file:"||window.__TRACE_DATA__)return;
 const trigger=byId("open-import");trigger.hidden=false;void setupSearch();
 trigger.onclick=()=>{if(!fields.children.length){sourceForm();sourceForm();}importDialog.showModal();};
 byId("close-import").onclick=()=>importDialog.close();byId("add-source").onclick=()=>{sourceForm();fields.lastChild.querySelector("input").focus();};
 byId("example").onclick=()=>{const chosen=state.data.cases[0];fields.replaceChildren();for(const d of chosen.documents.slice(0,2))sourceForm({...d,summary:d.summary+((d.refs||[]).length?"\n公开来源："+d.refs.map(r=>r.url).join(" "):"")});byId("import-title").value="我导入的公开案例";byId("import-status").textContent="已填入公开材料，可直接分析或替换摘录。";};
 byId("import-form").onsubmit=async event=>{event.preventDefault();const msg=byId("import-status"),submit=byId("analyze");submit.disabled=true;msg.textContent="正在比对来源线索…";
 try{const documents=[...fields.children].map(c=>Object.fromEntries([...c.querySelectorAll("[name]")].map(input=>[input.name,input.value.trim()])));const res=await fetch("./api/analyze",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({title:byId("import-title").value.trim()||"我导入的材料",documents})});if(!res.ok){const info=await res.text();let detail;try{const parsed=JSON.parse(info);detail=parsed.error||parsed.message;}catch{}throw new Error(detail||"HTTP "+res.status);}const c=await res.json();if(!c||!Array.isArray(c.documents)||!Array.isArray(c.groups))throw new Error("服务返回了不完整的结果");state.data.cases.push(c);const i=state.data.cases.length-1;const o=el("option","",c.title);o.value=String(i);byId("cases").append(o);state.view="groups";renderCase(i);msg.textContent="分析完成。";importDialog.close();byId("cases").focus();byId("workspace").scrollIntoView({block:"start"});}catch(err){msg.textContent="未能分析："+err.message;}finally{submit.disabled=false;}};
}
async function load(){
 const status=byId("status");try{
 const data=window.__TRACE_DATA__??await (async()=>{const res=await fetch("./api/workbench",{headers:{Accept:"application/json"}});if(!res.ok)throw new Error("HTTP "+res.status);return res.json();})();if(!Array.isArray(data.cases)||!data.cases.length)throw new Error("暂无案例");state.data=data;
 data.cases.forEach((c,i)=>{const o=el("option","",c.title);o.value=String(i);byId("cases").append(o);});byId("cases").addEventListener("change",e=>renderCase(Number(e.target.value)));
 for(const [button,view] of [["group-view","groups"],["list-view","list"]])byId(button).addEventListener("click",()=>{state.view=view;renderGraph();});
 setupImport();renderCase(0);renderEvaluation(data.evaluation);status.hidden=true;byId("app").hidden=false;
 }catch(err){status.textContent="案例加载失败："+err.message+"。请从本地服务打开此工作台后刷新。";}
}
load();
