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
  for(const b of document.querySelectorAll("#graph [data-doc],#flow [data-doc]"))b.setAttribute("aria-pressed",String(b.dataset.doc===String(id)));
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
 c.groups.forEach((g,i)=>{const docs=g.documents.map(id=>map.get(id)).filter(Boolean);docs.forEach(d=>shown.add(d.id));cluster("来源 "+(i+1),docs);});
 cluster("未归组",c.documents.filter(d=>!shown.has(d.id)),true);
if(!root.children.length)line(root,"empty","这个案例里还没有文章。");
 else{const key=el("p","legend");key.append(el("span","lg lg-arrow","实线箭头：引用"),el("span","lg lg-dash","虚线：内容重复"));root.append(key);}
 requestAnimationFrame(drawArcs);
}
function drawArcs(){
 const root=byId("graph"),c=state.case;if(!c||state.view!=="groups")return;
 const ns="http://www.w3.org/2000/svg";
 for(const rows of root.querySelectorAll(".cluster .rows")){
  rows.querySelector(".arcs")?.remove();
  const btn=new Map([...rows.querySelectorAll("[data-doc]")].map(b=>[b.dataset.doc,b])),box=rows.getBoundingClientRect();
  const svg=document.createElementNS(ns,"svg");svg.setAttribute("class","arcs");svg.setAttribute("aria-hidden","true");
  let n=0;
  for(const e of c.edges){const a=btn.get(String(e.from)),b=btn.get(String(e.to));if(!a||!b||!["derived","duplicate"].includes(e.relation))continue;
   const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect(),y1=ra.top+ra.height/2-box.top,y2=rb.top+rb.height/2-box.top,bulge=8+Math.min(10,Math.abs(y2-y1)/16);
   const p=document.createElementNS(ns,"path");p.setAttribute("d",`M0 ${y1}C${-bulge*1.7} ${y1} ${-bulge*1.7} ${y2} -1 ${y2}`);
   p.setAttribute("class","arc"+(e.relation==="duplicate"?" dup":""));if(e.relation==="derived")p.setAttribute("marker-end","url(#arrowhead)");svg.append(p);n++;}
  if(!n)continue;
  const defs=document.createElementNS(ns,"defs");defs.innerHTML='<marker id="arrowhead" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#0a5cff"/></marker>';
  svg.prepend(defs);rows.prepend(svg);
 }
}
addEventListener("resize",drawArcs);
function renderModelSignals(c,d,root){
 const offers=(c.suggestions||[]).filter(x=>x.from===d.id||x.to===d.id);
 if(!offers.length)return;
 root.append(el("div","subhead","模型认为可能相关"));
 line(root,"note","仅供参考，需要你自己核对来源，不影响来源数量。");
 for(const option of offers){
  const target=c.documents.find(x=>x.id===(option.from===d.id?option.to:option.from));
  if(!target)continue;
  const box=el("div","finding model-finding");
  const jump=el("button","jump",target.title);jump.type="button";jump.onclick=()=>pickDoc(target.id);
  box.append(jump);
  if(option.reasons?.length)line(box,"note",option.reasons.join("；"));
  root.append(box);
 }
}
function renderDetail(){
 const {case:c,doc:d}=state;const root=byId("detail");root.replaceChildren();if(!d){line(root,"note","还没有可看的文章。");return;}
 const gi=c.groups.findIndex(g=>g.documents.includes(d.id)),size=gi<0?0:c.groups[gi].documents.length;
 const first=["original","firsthand","primary","independent_claim"].includes(d.kind);
 const [vcls,vtext]=gi<0?["warn","暂时无法判断：没找到它和其他文章的关联线索。"]:size===1?["ok","这篇自成一个来源，算 1 次独立实测。"]:first?["ok","这篇是原始记录，其他几篇都出自它。"]:["dup","这篇是转述，和来源 "+(gi+1)+" 里的其他文章是同一次实验，不能重复计算。"];
 const verdict=el("p","verdict "+vcls,vtext);
 const m=el("div","detail-meta");meta(m,[d.platform,d.author,d.date]);root.append(verdict,m,el("h4","",d.title));line(root,"",d.summary);
 const url=safeURL(d.url);if(url){const a=el("a","source-link","阅读原文");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label","在新标签页阅读原文："+d.title);root.append(a);}
 const facts=Object.entries(d.facts||{}).filter(([,v])=>textValue(v)!=="");if(facts.length){root.append(el("div","subhead","关键细节"));const dl=el("dl","facts");for(const [k,v] of facts)dl.append(el("dt","",factLabels[k]||k),el("dd","",textValue(v)));root.append(dl);}
 const related=c.edges.filter(e=>e.from===d.id||e.to===d.id);
 root.append(el("div","subhead","和其他文章的关系"));
 if(!related.length)line(root,"note","没找到它和其他文章的关联线索，但这不等于它一定是独立实测。");
 related.forEach(e=>{const other=c.documents.find(x=>x.id===(e.from===d.id?e.to:e.from));if(!other)return;
 const box=el("div","finding");const relation=e.relation==="derived"?(e.from===d.id?"本文引用了这篇":"这篇引用了本文"):(e.label||labels[e.relation]||"相关文章");box.append(el("strong","",relation));const lst=el("ul");for(const reason of e.reasons||[])lst.append(el("li","",textValue(reason)));box.append(lst);const b=el("button","jump","对照："+other.title);b.type="button";b.addEventListener("click",()=>{pickDoc(other.id);byId("inspector").focus({preventScroll:true});});box.append(b);root.append(box);});
 renderModelSignals(c,d,root);
}
function renderHero(c){
 const flow=byId("flow"),map=new Map(c.documents.map(d=>[d.id,d]));flow.replaceChildren();
 const seen=new Set();let n=0;
 const add=(docs,unresolved,label)=>{
  if(!docs.length)return;
  const g=el("div","fg"+(unresolved?" pending":""));g.dataset.g=String(flow.children.length);g.addEventListener("mouseenter",()=>flow.dataset.hot=g.dataset.g);g.addEventListener("mouseleave",()=>delete flow.dataset.hot);const col=el("div","fg-docs");
  for(const d of docs){const b=el("button","fd");b.type="button";b.dataset.doc=String(d.id);b.setAttribute("aria-pressed",String(state.doc?.id===d.id));b.append(el("small","",[d.platform,labels[d.kind]].filter(Boolean).join(" · ")),el("span","",d.title));
   b.addEventListener("click",()=>{pickDoc(d.id,true);byId("workspace").scrollIntoView({behavior:"smooth",block:"start"});});col.append(b);}
  const node=el("div","fn");node.append(el("b","",label),el("small","",unresolved?"来源待确认":docs.length>1?docs.length+" 篇 → 1 次实测":"1 篇 = 1 次实测"));
  g.append(col,node);flow.append(g);
 };
 c.groups.forEach((g,i)=>{const docs=g.documents.map(id=>map.get(id)).filter(Boolean);docs.forEach(d=>seen.add(d.id));add(docs,false,"来源 "+(++n));});
 add(c.documents.filter(d=>!seen.has(d.id)),true,"未归组");
 flow.prepend(el("svg","flow-lines"));
 const t=byId("tally");t.replaceChildren();
 const part=(v,l,cls)=>{const s=el("span","t"+(cls?" "+cls:""));s.append(el("strong","",v),el("em","",l));return s;};
 t.append(part(c.stats.documents,"篇文章"),el("span","t-arrow","→"),part(c.stats.experiments,"个独立来源","gold"));
 if(c.stats.unresolved)t.append(el("span","t-pending","另有 "+c.stats.unresolved+" 篇待确认"));
 requestAnimationFrame(()=>drawFlow(true));
}
function drawFlow(animate){
 const flow=byId("flow"),old=flow.querySelector(".flow-lines");if(!old)return;
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("class","flow-lines");svg.setAttribute("aria-hidden","true");
 const box=flow.getBoundingClientRect();svg.setAttribute("viewBox","0 0 "+box.width+" "+box.height);
 let k=0;
 for(const g of flow.querySelectorAll(".fg")){const nb=g.querySelector(".fn").getBoundingClientRect(),ex=nb.left-box.left,ey=nb.top+nb.height/2-box.top;
  for(const d of g.querySelectorAll(".fd")){const r=d.getBoundingClientRect(),sx=r.right-box.left,sy=r.top+r.height/2-box.top,mx=sx+(ex-sx)*.55;
   const p=document.createElementNS(ns,"path");p.setAttribute("d",`M${sx} ${sy}C${mx} ${sy} ${mx} ${ey} ${ex} ${ey}`);p.setAttribute("class",g.classList.contains("pending")?"ln pend":"ln");p.dataset.g=g.dataset.g;
   if(animate){p.style.setProperty("--len","600");p.style.animationDelay=(k++*70)+"ms";p.classList.add("draw");}svg.append(p);}}
 old.replaceWith(svg);
}
addEventListener("resize",()=>{if(byId("flow")?.children.length)drawFlow(false);});
function renderTabs(i){
 const box=byId("case-tabs");box.replaceChildren();
 state.data.cases.forEach((c,k)=>{const b=el("button","tab",c.title.split(/[：:]/)[0]);b.type="button";b.setAttribute("role","tab");b.setAttribute("aria-selected",String(k===i));b.title=c.title;b.addEventListener("click",()=>{state.view="groups";renderCase(k);});box.append(b);});
}
function renderCase(i){renderTabs(i);
 const c=state.data.cases[i];state.case=c;state.doc=c.documents[0]||null;byId("cases").selectedIndex=i;byId("case-title").textContent=c.title;byId("description").textContent=c.description||"";byId("case-note").textContent=c.caseNote||"归组只回答“这些文章是不是同一次实测”，不判断测试结果是否属实、能否复现。";byId("boundary").open=false;
 renderHero(c);
 renderGraph();renderDetail();
}
function renderEvaluation(v){
 const p=byId("metrics");p.replaceChildren();if(!v){line(p,"note","还没有评估结果。");return;}
 const wrap=el("div","table-wrap"),table=el("table","result-table");table.append(el("caption","",v.pairs+" 对已标注文章对 · 同源 "+v.positive+" 对，非同源 "+v.negative+" 对"));const head=el("thead"),h=el("tr");for(const title of ["方法","查准率","召回率","F1","误合并","漏合并"]){const cell=el("th","",title);cell.scope="col";h.append(cell);}head.append(h);table.append(head);const body=el("tbody");
 for(const [name,x] of [["基线",v.baseline],["溯源算法",v.engine]]){if(!x)continue;const r=el("tr");const rowhead=el("th","",name);rowhead.scope="row";r.append(rowhead);for(const value of [percent(x.precision),percent(x.recall),percent(x.f1),x.fp,x.fn])r.append(el("td","",value??"—"));body.append(r);}table.append(body);wrap.append(table);p.append(wrap);
 const bars=el("div","bars");bars.append(el("h3","","找回了多少对同源文章"),el("p","takeaway",`在 ${v.pairs} 对人工标注的文章里，溯源算法找出了 ${v.engine.tp} 对同源，没有一对判错；只比文字相似度的话，只找出 ${v.baseline.tp} 对。`));
 for(const [name,x,cls] of [["基线",v.baseline,""],["溯源算法",v.engine,"hi"]]){if(!x)continue;const row=el("div","bar "+cls),track=el("div","track"),fill=el("div","fill");fill.style.width=Math.round((x.recall||0)*100)+"%";track.append(fill);row.append(el("span","bn",name),track,el("strong","",percent(x.recall)),el("small","","误合并 "+x.fp));bars.append(row);}

 if(v.sweep){
  const ctl=el("div","sweep"),lab=el("label","",""),out=el("strong","",""),rng=el("input");rng.type="range";rng.min="10";rng.max="90";rng.step="1";rng.value="62";
  lab.append("相似度门槛 ",out,rng);ctl.append(lab);const res=el("p","note");ctl.append(res);
  const base=bars.querySelector(".bar:not(.hi)");
  const run=()=>{const t=Number(rng.value)/100;let tp=0,fp=0,gold=0;
   for(const c of v.sweep){const par=Object.fromEntries(c.known.map(k=>[k,k])),find=k=>par[k]===k?k:(par[k]=find(par[k]));
    for(const [a,b,sc] of c.pairs)if(sc>=t)par[find(a)]=find(b);
    const goldSet=new Set();for(const g of c.gold)for(let i=0;i<g.length;i++)for(let j=i+1;j<g.length;j++)goldSet.add(g[i]+"|"+g[j]);
    for(const [a,b] of c.pairs){const same=find(a)===find(b),ok=goldSet.has(a+"|"+b)||goldSet.has(b+"|"+a);if(ok)gold++;if(same&&ok)tp++;if(same&&!ok)fp++;}}
   out.textContent=t.toFixed(2);const r=gold?tp/gold:0;
   if(base){base.querySelector(".fill").style.width=Math.round(r*100)+"%";base.querySelector("strong").textContent=percent(r);base.querySelector("small").textContent="误合并 "+fp;}
   res.textContent=`门槛 ${t.toFixed(2)}：找回 ${tp}/${gold} 对，误合并 ${fp} 对。调低门槛能多找回一些，误合并也会随之冒出来；溯源算法在同样的数据上是 ${v.engine.tp}/${gold} 对、误合并 ${v.engine.fp} 对。`;};
  rng.addEventListener("input",run);run();bars.append(ctl);
 }
 p.prepend(bars);
 const expl=el("details");expl.append(el("summary","","这些数字怎么读"));line(expl,"note","查准率：判为同源的文章对里，真正同源的比例。召回率：所有同源文章对里，被找出来的比例。F1 是两者的综合。误合并、漏合并都按文章对计数，不是按来源计数。");p.append(expl);
 const list=el("ul","method-notes");for(const n of v.notes||[])list.append(el("li","",textValue(n)));p.append(list);
}
function renderModelEvaluation(v){
 if(!v)return;
 const section=byId("ranker-eval"), panel=byId("ranker-metrics");section.hidden=false;panel.replaceChildren();
 line(panel,"note",`训练 ${v.sizes.train} 对，校准 ${v.sizes.calibration} 对，留出测试 ${v.sizes.test} 对（${v.caseCount} 个训练时没见过的主题）。样本很小，同一主题内的文章对并不互相独立。`);
 const wrap=el("div","table-wrap"),t=el("table","result-table");
 const h=el("tr");for(const x of ["方法（留出集）","找回同源","误报","查准率","F1"]){const c=el("th","",x);c.scope="col";h.append(c);}
 const head=el("thead");head.append(h);t.append(head);
 const body=el("tbody");
 const runs=[["文字相似度",v.test.lexical],["候选模型 V2",v.test.ranker]];
 if(v.audit)runs.push(["V2＋指标口径检查（回放）",v.audit.regression.guarded]);
 for(const [label, r] of runs){
  const row=el("tr");const labelCell=el("th","",label);labelCell.scope="row";row.append(labelCell);
  for(const x of [`${r.tp}/${v.positive}`,r.fp,percent(r.precision),percent(r.f1)])row.append(el("td","",x));
  body.append(row);
 }
 t.append(body);wrap.append(t);panel.append(wrap);
 const past=el("details");past.append(el("summary","","为什么要检查单位和版本"));
 line(past,"note",`第一版模型找回 ${v.priorTest.ranker.tp} 对，但有 ${v.priorTest.ranker.fp} 个误报，多出在“同一显卡、同一模型、但实测不同”的文章对上。V2 会先检查单位和构建版本是否冲突，并换了一批留出主题来验证，两次分数不能直接比较。`);
 panel.append(past);
 if(v.audit){
  const details=el("details");details.append(el("summary","","新主题上的表现"));
  const fresh=v.audit.fresh;const of=fresh.guarded.tp+fresh.guarded.fn;
  line(details,"note",`在两个没参与训练和校准的新主题上，共 ${fresh.pairs} 对。文字相似度找回 ${fresh.lexical.tp}/${of}，误报 ${fresh.lexical.fp}；模型加口径检查找回 ${fresh.guarded.tp}/${of}，误报 ${fresh.guarded.fp}。模型只负责提示候选，不能代替人工核查引用。`);
  panel.append(details);
 }
 const examples=el("details");examples.append(el("summary","","看几个样例"));
 for(const item of v.examples){
  const r=el("div","finding model-finding");const hit=item.model.decision==="candidate";
  r.append(el("strong","",hit?"模型找到了":"这对同源，模型没找到"));
  for(const d of [item.a,item.b]){
   const u=safeURL(d.url);if(!u)continue;
   const link=el("a","source-link",d.title+" ↗");link.href=u;link.target="_blank";link.rel="noopener noreferrer";r.append(link);
  }
  examples.append(r);
 }
 panel.append(examples);
}
const importDialog=byId("import-dialog"),fields=byId("import-rows");
function sourceForm(initial={}){
 const card=el("section","input-source");const h=el("div","row-heading"),name=el("h4");const remove=el("button","","删除");remove.type="button";remove.addEventListener("click",()=>{card.remove();renumber();});h.append(name,remove);card.append(h);const grid=el("div","fields");
 for(const [k,l,t,wide] of [["title","文章标题","input",true],["url","文章链接（https）","input",true],["kind","文章类型","select",false],["author","作者（选填）","input",false],["summary","原文摘录或摘要","textarea",true]]){
 const label=el("label","field"+(wide?" wide":""),l);const input=el(t);input.name=k;
 if(k==="kind"){for(const [code,val] of [["unknown","不确定"],["original","作者自己的实测"],["report","转述或报道"],["repost","原样转载"]]){const o=el("option","",val);o.value=code;input.append(o);}}
 else if(k==="url"){input.type="url";input.pattern="https://.+";input.placeholder="https://…";input.maxLength=1000;}else input.maxLength=k==="summary"?5000:k==="author"?100:200;
 input.required=k!=="author" && k!=="kind";input.value=initial[k]??(k==="kind"?"unknown":"");label.append(input);grid.append(label);}
 card.append(grid);fields.append(card);renumber();
}
function renumber(){const rows=[...fields.children];rows.forEach((c,i)=>{c.querySelector("h4").textContent="文章 "+(i+1);c.querySelector("button").hidden=rows.length<=2;});byId("add-source").disabled=rows.length>=8;}
async function setupSearch(){
 const box=byId("official-search"), button=byId("official-search-run"), input=byId("official-query"), status=byId("official-search-status");
 try{const response=await fetch("./api/search/status");if(!response.ok)return;box.hidden=false;
 const {enabled}=await response.json();
 if(!enabled){input.disabled=true;button.disabled=true;status.textContent="还没配置知乎搜索密钥，可以先手动粘贴文章。";return;}
 button.onclick=async()=>{const q=input.value.trim();if(q.length<2){status.textContent="至少输入两个字";return;}button.disabled=true;status.textContent="正在搜索…";
 try{const r=await fetch("./api/search?q="+encodeURIComponent(q));const j=await r.json();if(!r.ok)throw new Error(j.error);if(j.documents.length<2){status.textContent="只搜到不到两条结果，换个更具体的关键词试试。";return;}
 fields.replaceChildren();j.documents.slice(0,6).forEach(sourceForm);byId("import-title").value=q;
 status.textContent="已填入 "+fields.children.length+" 条。这些是摘要，不是全文，建议再核对原帖和引用。";
 }catch(err){status.textContent=err.message;}finally{button.disabled=false;}};
 }catch{}
}
function setupImport(){
 if(location.protocol==="file:"||window.__TRACE_DATA__){byId("import-hint").hidden=false;return;}
 const heroBtn=byId("hero-import"),trigger=heroBtn;heroBtn.hidden=false;void setupSearch();
 trigger.onclick=heroBtn.onclick=()=>{if(!fields.children.length){sourceForm();sourceForm();}importDialog.showModal();};
 byId("close-import").onclick=()=>importDialog.close();byId("add-source").onclick=()=>{sourceForm();fields.lastChild.querySelector("input").focus();};
 byId("example").onclick=()=>{const chosen=state.data.cases[0];fields.replaceChildren();for(const d of chosen.documents.slice(0,2))sourceForm({...d,summary:d.summary+((d.refs||[]).length?"\n引用链接："+d.refs.map(r=>r.url).join(" "):"")});byId("import-title").value="我的案例";byId("import-status").textContent="已填入示例，可以直接分析，也可以换成自己的摘录。";};
 byId("import-form").onsubmit=async event=>{event.preventDefault();const msg=byId("import-status"),submit=byId("analyze");submit.disabled=true;msg.textContent="正在分析…";
 try{const documents=[...fields.children].map(c=>Object.fromEntries([...c.querySelectorAll("[name]")].map(input=>[input.name,input.value.trim()])));const res=await fetch("./api/analyze",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({title:byId("import-title").value.trim()||"我的案例",documents})});if(!res.ok){const info=await res.text();let detail;try{const parsed=JSON.parse(info);detail=parsed.error||parsed.message;}catch{}throw new Error(detail||"HTTP "+res.status);}const c=await res.json();if(!c||!Array.isArray(c.documents)||!Array.isArray(c.groups))throw new Error("服务返回的结果不完整");state.data.cases.push(c);const i=state.data.cases.length-1;const o=el("option","",c.title);o.value=String(i);byId("cases").append(o);state.view="groups";renderCase(i);msg.textContent="分析完成";importDialog.close();byId("cases").focus();byId("try").scrollIntoView({block:"start"});}catch(err){msg.textContent="分析失败："+err.message;}finally{submit.disabled=false;}};
}
async function load(){
 const status=byId("status");try{
 const data=window.__TRACE_DATA__??await (async()=>{const res=await fetch("./api/workbench",{headers:{Accept:"application/json"}});if(!res.ok)throw new Error("HTTP "+res.status);return res.json();})();if(!Array.isArray(data.cases)||!data.cases.length)throw new Error("没有案例");state.data=data;
 data.cases.forEach((c,i)=>{const o=el("option","",c.title);o.value=String(i);byId("cases").append(o);});byId("cases").addEventListener("change",e=>renderCase(Number(e.target.value)));
 for(const [button,view] of [["group-view","groups"],["list-view","list"]])byId(button).addEventListener("click",()=>{state.view=view;renderGraph();});
 byId("hero-live").hidden=false;setupImport();renderCase(0);renderEvaluation(data.evaluation);renderModelEvaluation(data.modelEvaluation);status.hidden=true;byId("app").hidden=false;
 }catch(err){status.textContent="加载失败："+err.message+"。请用 python3 run.py 启动本地服务后刷新页面。";}
}
load();
