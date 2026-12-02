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
 const doc=state.case.documents.find(d=>d.id===id);
 if(!doc)return;
 state.doc=doc;
 for(const button of document.querySelectorAll("#flow [data-doc], #graph [data-doc]")){
  button.setAttribute("aria-pressed",String(button.dataset.doc===id));
 }
 renderDetail();
 if(!byId("first-proof").hidden)showProof(doc);
 if(nav && matchMedia("(max-width:860px)").matches)showInspector();
}
function focusSection(section,block="nearest"){
 if(section.tabIndex<0)section.tabIndex=-1;
 section.focus({preventScroll:true});
 section.scrollIntoView({block});
}
function showCaseResult(){
 byId("hero-result-title").focus({preventScroll:true});
 byId("hero-live").scrollIntoView({block:"start"});
}
function revealProof(){
 const proof=byId("first-proof"),index=byId("route-index");
 if(matchMedia("(max-width:760px)").matches){
  index.open=false;
  proof.focus({preventScroll:true});
  index.scrollIntoView({block:"start"});
 }else focusSection(proof,"nearest");
}
function showInspector(section=byId("inspector")){
 if(matchMedia("(max-width:860px)").matches)byId("back-to-articles").hidden=false;
 focusSection(section,"start");
}
function proofEdges(c,doc){
 const outgoing=c.edges.filter(edge=>edge.from===doc.id && edge.relation!=="duplicate");
 if(outgoing.length)return outgoing;
 const group=c.groups.find(item=>item.documents.includes(doc.id));
 if(group?.id===doc.id)return [];
 const matches=c.edges.filter(edge=>edge.relation==="duplicate" && (edge.from===doc.id || edge.to===doc.id));
 const same=matches.find(edge=>edge.from===group?.id || edge.to===group?.id)||matches[0];
 return same?[{...same,from:doc.id,to:same.from===doc.id?same.to:same.from}]:[];
}
function markedText(target,passage){
 let end=0;
 for(const span of passage.spans){
  if(span.start<end || span.end<=span.start)continue;
  const mark=el("mark","",passage.text.slice(span.start,span.end));
  mark.dataset.kind=span.kind;
  target.append(passage.text.slice(end,span.start),mark);
  end=span.end;
 }
 target.append(passage.text.slice(end));
}
function proofPage(page,doc,label,excerpt=doc.summary,linkToArticle=false){
 page.querySelector(".proof-kind").textContent=[label,doc.onlineSource||doc.platform].filter(Boolean).join(" / ");
 const title=page.querySelector("h3"),name=doc.graphLabel||doc.title;
 const url=linkToArticle?safeURL(doc.url):null;
 title.textContent=name;
 if(url){
  const anchor=el("a","proof-article",name);
  anchor.href=url;anchor.target="_blank";anchor.rel="noopener noreferrer";
  anchor.setAttribute("aria-label","打开文章原文："+name);
  const arrow=el("span",""," ↗");arrow.setAttribute("aria-hidden","true");
  anchor.append(arrow);title.replaceChildren(anchor);
 }
 const passage=page.querySelector(".proof-passage");
 passage.replaceChildren();
 page.querySelector(".passage-full")?.remove();
 if(!excerpt)return;
 const rows=ClaimAlignment.sentences(excerpt);
 const end=excerpt.length>172?(rows.filter(part=>part.end<=164).at(-1)?.end||164):excerpt.length;
 markedText(passage,ClaimAlignment.passage(excerpt.slice(0,end)+(end<excerpt.length?"…":"")));
 if(end<excerpt.length){
  const full=el("details","passage-full"),body=el("p");
  markedText(body,ClaimAlignment.passage(excerpt));
  full.append(el("summary","","完整摘录"),body);page.append(full);
 }
}
function comparedFact(doc,other){
 for(const [field,value] of Object.entries(doc.facts||{})){
  const left=textValue(value),right=textValue(other.facts?.[field]);
  if(left && right && left!==right)return {field,left,right};
 }
 return null;
}
function renderRecheck(c,doc,edge){
 const section=byId("proof-recheck"),choices=byId("recheck-choices"),output=byId("recheck-output");
 const check=doc.recheck;
 section.hidden=!(check && edge?.to===check.sourceId);
 choices.replaceChildren();output.replaceChildren();
 if(section.hidden)return;
 function compare(choice,selected){
  for(const button of choices.children)button.setAttribute("aria-pressed",String(button===selected));
  const item=ClaimAlignment.align(c,doc.id,choice.claim);
  if(!item.calculation || item.right.docId!==check.sourceId){
   output.replaceChildren(el("p","note",item.reason));
   return;
  }
  const {baseline,current,calculated}=item.calculation;
  const pair=el("dl","reading-bars");
  for(const [name,value] of [[choice.label,baseline],[check.current,current]]){
   const row=el("div","reading-row"),track=el("span","reading-track");
   const fill=el("i");fill.style.width=(100*value/Math.max(current,baseline))+"%";
   track.append(fill);track.setAttribute("aria-hidden","true");
   const reading=el("dd","",value+" "+check.unit);
   row.append(el("dt","",name),reading,track);pair.append(row);
  }
  const result=el("output","reading-result");
  result.append(el("span","","复算增幅"),el("strong","",(calculated/100).toLocaleString("zh-CN",{style:"percent",maximumFractionDigits:2,signDisplay:"always"})));
  if(item.status!=="supported")result.append(el("small","",item.label));
  const expression=el("p","reading-formula",`(${current} − ${baseline}) ÷ ${baseline} × 100%`);
  output.replaceChildren(pair,result,expression);
 }
 for(const choice of check.choices){
  const button=el("button","",choice.label);button.type="button";
  button.onclick=()=>compare(choice,button);choices.append(button);
 }
 compare(check.choices[0],choices.firstElementChild);
}
function proofLabel(c,doc,edge){
 if(edge?.manual)return "你补充的出处";
 const group=c.groups.find(item=>item.documents.includes(doc.id));
 if(edge?.relation==="derived")return group?.documents.includes(edge.to)?"引用同一次实测":"引用另一篇材料";
 if(edge?.relation==="duplicate")return "同一次测试的刊载版本";
 if(edge?.relation==="reference")return "出处线索 · 未据此归组";
 if(edge?.relation==="peer")return "两组第一手实测";
 if(group?.id===doc.id)return "第一手实测";
 if(c.edges.some(item=>item.to===doc.id && item.relation!=="duplicate"))return "其他文章指向的材料";
 return "没找到引用";
}
function showProof(doc,focus=false,sourceId){
 const c=state.case,proof=byId("first-proof"),left=proof.querySelector(".citing"),right=byId("proof-source-page");
 const detail=byId("first-proof-detail"),reason=byId("first-proof-reason"),link=byId("first-proof-source"),choices=byId("proof-choices");
 const edges=proofEdges(c,doc),group=c.groups.find(item=>item.documents.includes(doc.id));
 const original=group?.id===doc.id;
 const docs=new Map(c.documents.map(item=>[item.id,item]));
 const incoming=c.edges.some(edge=>edge.to===doc.id && edge.relation!=="duplicate");
 const peerChoices=original?c.groups.filter(item=>item.id!==doc.id).map(item=>({to:item.id,relation:"peer"})):[];
 const options=[...(edges.length?edges:[null]),...peerChoices];
 const linkText={derived:"打开出处 ↗",duplicate:"打开对照版本 ↗",reference:"查看出处线索 ↗",peer:"打开另一篇原文 ↗"};
 proof.querySelector(".proof-more").open=false;
 function select(edge,selected){
  const source=edge?docs.get(edge.to):null;
  const relation=edge?.relation;
  detail.textContent=proofLabel(c,doc,edge);
  proof.dataset.relation=relation||(original?"original":incoming?"source":"unresolved");
  proofPage(left,doc,original?"第一手材料":labels[doc.kind]||"收录文章",doc.summary,Boolean(source));
  right.hidden=!source;
  if(source){
   const kind=edge.manual?"你补充的摘录":relation==="duplicate"?"对照刊载":relation==="peer"?"第一手材料":"出处";
   proofPage(right,source,kind,edge.excerpt||source.summary);
  }
  const fact=relation==="peer"?comparedFact(doc,source):null;
  reason.replaceChildren();
  if(fact)reason.append(el("strong","",fact.field+"对照"),` ${fact.left} ／ ${fact.right}`);
  else if(edge?.reasons?.length)reason.textContent=textValue(edge.reasons[0]);
  const url=safeURL((source||doc).url);
  link.hidden=!url;
  link.textContent=edge?.manual?"打开补充出处 ↗":linkText[relation]||"打开原文 ↗";
  if(url)link.href=url;
  else link.removeAttribute("href");
  for(const button of choices.children)button.setAttribute("aria-pressed",String(button===selected));
  renderRecheck(c,doc,edge);
 }
 choices.replaceChildren();
 choices.hidden=options.length<2;
 choices.setAttribute("aria-label",peerChoices.length?"选择对照材料":"切换出处");
 if(!choices.hidden)for(const edge of options){
  const source=edge?docs.get(edge.to):null;
  const title=source?(source.graphLabel||source.title):"只看这篇";
  const button=el("button","",edge?.manual?`${title}（补充）`:title);
  button.type="button";button.onclick=()=>select(edge,button);choices.append(button);
 }
 proof.hidden=false;
 const index=sourceId?Math.max(0,options.findIndex(edge=>edge?.to===sourceId)):0;
 select(options[index],choices.children[index]);
 if(focus)revealProof();
}
function meta(container,items){const values=items.filter(v=>v!==undefined&&v!==null&&v!=="");values.forEach((v,i)=>container.append(el("span","",(i?"· ":"")+v)));}
function docButton(d){
 const b=el("button","doc");b.type="button";b.dataset.doc=String(d.id);b.setAttribute("aria-pressed",String(state.doc?.id===d.id));b.setAttribute("aria-controls","detail");
 const m=el("span","row-meta");meta(m,[d.onlineSource||d.platform,d.date,labels[d.kind]||(d.kind && /[\u3400-\u9fff]/u.test(d.kind)?d.kind:"")]);b.append(m,el("strong","",d.title));b.addEventListener("click",()=>pickDoc(d.id,true));return b;
}
function caseGroups(c){
 const docs=new Map(c.documents.map(doc=>[doc.id,doc]));
 const assigned=new Set(c.groups.flatMap(group=>group.documents));
 const references=new Set(c.edges.filter(edge=>edge.relation==="reference").flatMap(edge=>[edge.from,edge.to]));
 const groups=c.groups.map(({id,documents},index)=>{
  const original=docs.get(id);
  return {root:id,title:original?.graphLabel||original?.title||"实测 "+(index+1),docs:documents.map(key=>docs.get(key)).filter(Boolean)};
 });
 const other=c.documents.filter(doc=>!assigned.has(doc.id));
 const linked=other.filter(doc=>references.has(doc.id));
 const unresolved=other.filter(doc=>!references.has(doc.id));
 if(linked.length)groups.push({title:"有出处线索",docs:linked,pending:true});
 if(unresolved.length)groups.push({title:"没找到引用",docs:unresolved,pending:true,unresolved:true});
 return groups;
}
function renderGraph(){
 const c=state.case,root=byId("graph");root.replaceChildren();
 byId("group-view").setAttribute("aria-pressed",String(state.view==="groups"));byId("list-view").setAttribute("aria-pressed",String(state.view==="list"));
 if(state.view==="list"){
  const rows=el("div","rows");
  for(const doc of c.documents)rows.append(docButton(doc));
  root.append(rows);
  return;
 }
 for(const group of caseGroups(c)){
  const section=el("section","cluster"+(group.unresolved?" unresolved":""));
  const title=el("h4","cluster-title",group.title);
  title.append(el("small","muted",group.docs.length+" 篇"));
  const rows=el("div","rows");
  rows.append(...group.docs.map(docButton));
  section.append(title,rows);root.append(section);
 }
 if(!root.children.length)line(root,"empty","这个案例里还没有文章。");
 else root.append(el("p","legend"));
 requestAnimationFrame(drawArcs);
}
function drawArcs(){
 const root=byId("graph"),c=state.case;if(!c||state.view!=="groups")return;
 const ns="http://www.w3.org/2000/svg";
 const types=new Set();
 for(const [index,rows] of [...root.querySelectorAll(".cluster .rows")].entries()){
  const marker="arrowhead-"+index;
  rows.querySelector(".arcs")?.remove();
  const btn=new Map([...rows.querySelectorAll("[data-doc]")].map(b=>[b.dataset.doc,b])),box=rows.getBoundingClientRect();
  const svg=document.createElementNS(ns,"svg");svg.setAttribute("class","arcs");svg.setAttribute("aria-hidden","true");
  for(const e of c.edges){const a=btn.get(String(e.from)),b=btn.get(String(e.to));if(!a||!b)continue;
   const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect(),y1=ra.top+ra.height/2-box.top,y2=rb.top+rb.height/2-box.top,bulge=8+Math.min(10,Math.abs(y2-y1)/16);
   const p=document.createElementNS(ns,"path");p.setAttribute("d",`M0 ${y1}C${-bulge*1.7} ${y1} ${-bulge*1.7} ${y2} -1 ${y2}`);
   p.setAttribute("class","arc "+e.relation);
   if(e.relation!=="duplicate")p.setAttribute("marker-end",`url(#${marker})`);
   svg.append(p);types.add(e.relation);}
  if(!svg.childElementCount)continue;
  const defs=document.createElementNS(ns,"defs");
  defs.innerHTML=`<marker id="${marker}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="currentColor"/></marker>`;
  svg.prepend(defs);rows.prepend(svg);
 }
 const legend=root.querySelector(".legend");
 if(legend){
  legend.hidden=!types.size;
  legend.replaceChildren(...[
   ["derived","实线 · 转述"],["reference","点线 · 出处线索"],["duplicate","虚线 · 同稿"]
  ].filter(([relation])=>types.has(relation)).map(([relation,label])=>el("span","lg "+relation,label)));
 }
}
addEventListener("resize",drawArcs);
function renderModelSignals(c,d,root){
 const offers=(c.suggestions||[]).filter(x=>x.from===d.id||x.to===d.id);
 if(!offers.length)return;
 root.append(el("div","subhead","模型认为可能相关"));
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
function claimExcerpt(label,passage,includeLink=true){
 const part=el("div","claim-passage");
 part.append(el("strong","",label));
 const quote=el("blockquote");
 markedText(quote,passage);part.append(quote);
 const url=safeURL(passage.url);
 if(includeLink&&url){
  const a=el("a","source-link","打开出处");
  a.href=url;a.target="_blank";a.rel="noopener noreferrer";part.append(a);
 }
 return part;
}
function renderClaimPanel(c,doc,root){
 const panel=el("details","claim-panel");panel.id="claim-check";
 const summary=el("summary","","核对一句话");summary.id="first-proof-check";panel.append(summary);
 if(!c.edges.some(edge=>edge.from===doc.id)){
  line(panel,"note","这篇是最上游的原文，没有更早的出处可对照。其他文章会拿它来核对。");
  root.append(panel);return;
 }
 const checkable=ClaimAlignment.audit(c,doc.id);
 if(!checkable.length){
  line(panel,"note","这篇文章里没有能和出处对照的读数，所以没有可核对的句子。换一篇带数字的文章试试。");
  root.append(panel);return;
 }
 const form=el("form"),select=el("select"),selection=el("div","field");selection.append(el("span","field-label","选一句"));
 select.id="claim-sentence";
 const options=[...new Set([doc.title,...ClaimAlignment.sentences(doc.summary).map(part=>part.text)])];
 for(const value of options)select.add(new Option(value,value));
 const best=options.indexOf(checkable[0].sentence);
 const first=best>=0?best:options.findIndex((value,i)=>i>0&&/\d/.test(value));
 select.selectedIndex=first>=0?first:0;
 select.hidden=true;
 const picker=el("div","sentence-picker");picker.setAttribute("role","radiogroup");picker.setAttribute("aria-label","选一句");
 const sync=()=>[...picker.children].forEach((b,i)=>b.setAttribute("aria-checked",String(i===select.selectedIndex)));
 options.forEach((value,i)=>{const b=el("button","sentence-option",value);b.type="button";b.setAttribute("role","radio");b.onclick=()=>{select.selectedIndex=i;sync();};picker.append(b);});
 sync();selection.append(picker,select);
 const rewrite=el("details");rewrite.id="claim-rewrite";
 rewrite.append(el("summary","","试验自己的改写"));
 const label=el("label","field","输入一句话"),input=el("textarea");input.id="claim-text";input.maxLength=700;label.append(input);rewrite.append(label);
 const actions=el("div","claim-actions"),submit=el("button","","核对这句话"),audit=el("button","","逐句审核材料");
 submit.id="claim-submit";submit.type="submit";audit.id="claim-audit";audit.type="button";actions.append(submit,audit);
 form.append(selection,rewrite,actions);
 const list=el("div");list.id="audit-results";list.hidden=true;
 const result=el("div");result.id="claim-result";result.hidden=true;
 function display(item,custom,demo=false){
  result.dataset.mode=custom?"rewrite":"material";
  const status=el("p","claim-verdict",item.label);status.dataset.verdict=item.status;status.setAttribute("role","status");
  const comparison=el("div","claim-comparison");
  comparison.append(claimExcerpt(demo?"示例改写":custom?"你输入的说法":"文章中的说法",item.left,!custom));
  if(item.right)comparison.append(claimExcerpt(item.path.at(-1)?.manual?"你补充的出处片段":"出处片段",item.right));
  result.replaceChildren(status,el("p","note",item.reason),comparison);
  for(const alternative of item.alternatives||[])result.append(claimExcerpt(alternative.title,alternative));
  const paths=[item.path,...(item.alternatives||[]).map(p=>p.path)].filter(path=>path.length);
  if(paths.length){
   const chain=el("details");chain.append(el("summary","","查看引用路径"));
   for(const path of paths){
    const steps=el("ol");
    for(const edge of path){
     const from=c.documents.find(d=>d.id===edge.from),to=c.documents.find(d=>d.id===edge.to);
     const step=el("li","",""+(from.graphLabel||from.title)+" → "+(to.graphLabel||to.title));
     if(edge.evidence)line(step,"note",textValue(edge.evidence));
     steps.append(step);
    }
    chain.append(steps);
   }
   result.append(chain);
  }
  const download=el("button","jump","下载核对记录");
  download.type="button";download.onclick=()=>downloadJSON("主张核对记录.json",{
   schemaVersion:1,caseTitle:c.title,inputMode:demo?"example-rewrite":custom?"user-rewrite":"material",...item
  });
  result.append(download);
  if(demo){
   const own=el("button","jump","分析我的材料");
   own.type="button";own.onclick=openMaterialEditor;result.append(own);
  }
  result.hidden=false;
 }
 const clear=()=>{result.replaceChildren();result.hidden=true;};
 select.onchange=clear;
 input.oninput=()=>{delete input.dataset.demo;input.setCustomValidity("");clear();};
 rewrite.ontoggle=()=>{
  selection.hidden=rewrite.open;
  input.setCustomValidity("");
  if(!rewrite.open)delete input.dataset.demo;
  if(result.dataset.mode!==(rewrite.open?"rewrite":"material"))clear();
 };
 form.onsubmit=event=>{
  event.preventDefault();
  const custom=rewrite.open,sentence=custom?input.value.trim():select.value;
  if(custom&&ClaimAlignment.sentences(sentence).length!==1){
   input.setCustomValidity("请输入一句要核对的话。");input.reportValidity();return;
  }
  selection.hidden=custom;
  display(ClaimAlignment.align(c,doc.id,sentence),custom,custom&&input.dataset.demo==="true");
  focusSection(result,"start");
 };
 audit.onclick=()=>{
  clear();
  const rows=ClaimAlignment.audit(c,doc.id),items=el("ol","claim-audit");
  const summary=el("p","note",rows.length?`找到 ${rows.length} 条主张：${rows.filter(row=>row.result.status==="supported").length} 条一致，${rows.filter(row=>row.result.status!=="supported").length} 条有出入或缺证据。点一条看出处。`:"可手动选一句核对。");
  summary.setAttribute("role","status");
  list.replaceChildren(summary);list.hidden=false;
  for(const row of rows){
   const item=el("li"),button=el("button","audit-row");
   const chip=el("span","audit-chip",row.result.label);chip.dataset.verdict=row.result.status;
   button.append(chip,el("span","audit-text",row.sentence));
   button.type="button";
   button.onclick=()=>{rewrite.open=false;display(row.result,false);focusSection(result);};
   item.append(button);items.append(item);
  }
  if(rows.length){
   const save=el("button","jump","下载整篇记录");save.type="button";
   save.onclick=()=>downloadJSON("整篇核对记录.json",{schemaVersion:1,caseTitle:c.title,material:doc.url,claims:rows});
   list.append(items,save);
  }
 };
 panel.append(form,list,result);root.append(panel);
}
function renderDetail(){
 const {case:c,doc:d}=state,root=byId("detail"),check=byId("proof-claims");
 root.replaceChildren();check.replaceChildren();
 if(!d){line(root,"note","还没有可看的文章。");return;}
 const edges=proofEdges(c,d);
 const verdict=edges.length>1?`${edges.length} 条出处线索`:proofLabel(c,d,edges[0]);
 const m=el("div","detail-meta");meta(m,[d.platform,d.author,d.date]);
 root.append(el("p","proof-kind",verdict),m,el("h4","",d.title));line(root,"detail-summary",d.summary);
 const actions=el("div","detail-actions");
 const url=safeURL(d.url);if(url){const a=el("a","source-link","阅读原文");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label","在新标签页阅读原文："+d.title);actions.append(a);}
 const add=el("button","jump","补充出处");add.type="button";add.setAttribute("aria-haspopup","dialog");add.setAttribute("aria-controls","import-dialog");
 add.dataset.addReference="detail";
 const verify=el("button","jump","核对这篇的说法");verify.type="button";verify.setAttribute("aria-controls","claim-check");
 verify.onclick=()=>{
  byId("claim-check").open=true;
  focusSection(byId("first-proof-check"),"start");
 };
 actions.append(add,verify);root.append(actions);
 renderClaimPanel(c,d,check);
 const more=el("details","detail-more");more.append(el("summary","","归组依据"));
 const facts=Object.entries(d.facts||{}).filter(([,v])=>textValue(v)!=="");if(facts.length){more.append(el("div","subhead","关键细节"));const dl=el("dl","facts");for(const [k,v] of facts)dl.append(el("dt","",factLabels[k]||k),el("dd","",textValue(v)));more.append(dl);}
 const related=c.edges.filter(e=>e.from===d.id||e.to===d.id);
 const relations=el("div","subhead","和其他文章的关系");relations.id="document-relations";more.append(relations);
 if(!related.length)line(more,"note","暂无引用关系。");
 related.forEach(e=>{const other=c.documents.find(x=>x.id===(e.from===d.id?e.to:e.from));if(!other)return;
 const box=el("div","finding");const relation=e.relation==="derived"?(e.from===d.id?"本文引用了这篇":"这篇引用了本文"):(e.label||labels[e.relation]||"相关文章");box.append(el("strong","",relation));const lst=el("ul");for(const reason of e.reasons||[])lst.append(el("li","",textValue(reason)));box.append(lst);const b=el("button","jump","对照："+other.title);b.type="button";b.addEventListener("click",()=>{pickDoc(other.id);byId("inspector").focus({preventScroll:true});});box.append(b);more.append(box);});
 renderModelSignals(c,d,more);
 root.append(more);
}
function renderHero(c){
 const flow=byId("flow");
 flow.replaceChildren();
 for(const group of caseGroups(c)){
  const section=el("section","trace-group");
  if(group.pending)section.dataset.pending="";
  const title=group.root?(group.docs.length>1?"同一次实测":"独立实测"):group.title;
  section.append(el("h3","trace-group-title",title));
  for(const doc of group.docs){
   const button=el("button","fd");button.type="button";button.dataset.doc=doc.id;
   if(doc.id===group.root)button.classList.add("root-doc");
   button.setAttribute("aria-controls","first-proof");
   button.setAttribute("aria-pressed",String(state.doc?.id===doc.id));
   const symbol=el("i","document-symbol");symbol.setAttribute("aria-hidden","true");
   const caption=el("span","document-caption");
   caption.append(el("small","",doc.onlineSource||doc.platform),el("span","document-title",doc.graphLabel||doc.title));
   button.append(symbol,caption);
   button.onclick=()=>{
    pickDoc(doc.id);
    revealProof();
   };
   section.append(button);
  }
  flow.append(section);
 }
 byId("route-count").textContent=c.stats.documents+" 篇";
 const tally=byId("tally");
 const part=(value,label)=>{
  const span=el("span","t");
  span.append(el("strong","",value),el("em","",label));
  return span;
 };
 const arrow=el("span","t-arrow","→");arrow.setAttribute("aria-hidden","true");
 const references=c.edges.filter(edge=>edge.relation==="reference");
 const measure=c.stats.experiments || !references.length?part(c.stats.experiments,"组实测来源"):part(references.length,"条出处线索");
 measure.classList.add("emphasis");
 tally.replaceChildren(part(c.stats.documents,"篇文章"),arrow,measure);
 if(c.stats.unresolved){
  const pending=el("button","t-pending",c.stats.unresolved+" 篇没找到引用");
  pending.type="button";
  pending.onclick=()=>{
   byId("route-index").open=true;
   focusSection(flow.querySelector("[data-pending] button"),"nearest");
  };
  tally.append(pending);
 }
}
function positionCaseIndicator(animate=false){
 const samples=byId("sample-links"),indicator=samples.querySelector(".case-indicator");
 const button=samples.querySelector("button[aria-pressed=true]");
 if(!button){indicator.hidden=true;return;}
 const start=indicator.getBoundingClientRect();
 indicator.getAnimations().forEach(animation=>animation.cancel());
 indicator.style.setProperty("--indicator-x",`${button.offsetLeft}px`);
 indicator.style.setProperty("--indicator-y",`${button.offsetTop+button.offsetHeight-2}px`);
 indicator.style.setProperty("--indicator-width",`${button.offsetWidth}px`);
 indicator.hidden=false;
 if(!animate||!start.width||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const end=indicator.getBoundingClientRect();
 if(!end.width)return;
 indicator.animate([
  {transform:`translate(${start.left-end.left}px, ${start.top-end.top}px) scaleX(${start.width/end.width})`},
  {offset:.72,transform:"scaleX(1.14)"},
  {transform:"scaleX(1)"}
 ],{duration:430,easing:"cubic-bezier(.2,.75,.3,1)"});
}
function replay(node,name){node.classList.remove(name);void node.offsetWidth;node.classList.add(name);}
function syncCaseTabs(active){
 const box=byId("case-tabs");if(!box)return;
 box.replaceChildren();
 state.data.cases.forEach((c,index)=>{
  const raw=(index>=state.sampleCount?"搜索：":"")+c.title.split("：")[0],name=raw.length>16?raw.slice(0,16)+"…":raw;
  const b=el("button","",name);b.type="button";b.title=c.title;
  b.setAttribute("aria-pressed",String(index===active));
  b.onclick=()=>renderCase(index,true);box.append(b);
 });
}
function renderCase(i,animate=false){
 const c=state.data.cases[i];
 replay(byId("hero-live"),"swap");
 const cited=c.edges.find(edge=>edge.relation==="derived")||c.edges.find(edge=>edge.relation==="reference");
 const mirror=c.documents.find(doc=>doc.kind==="mirror" && proofEdges(c,doc).length);
 state.case=c;
 state.doc=c.documents.find(doc=>doc.id===cited?.from)||mirror||c.documents[0]||null;
 byId("case-tools").hidden=state.data.cases.length===state.sampleCount;
 byId("cases").selectedIndex=i;
 syncCaseTabs(i);
 byId("result-provider").textContent=c.sourceProvider||(i<state.sampleCount?"内置案例":"导入的材料");
 byId("hero-result-title").textContent=c.title;
 byId("route-index").open=!matchMedia("(max-width:760px)").matches;
 for(const button of byId("sample-links").querySelectorAll("button"))button.setAttribute("aria-pressed",String(Number(button.dataset.caseIndex)===i));
 positionCaseIndicator(animate);
 byId("hero-live").hidden=false;
 byId("case-title").textContent=i<state.sampleCount?"全部文章":c.title;
 byId("description").textContent=c.description||"";
 byId("case-note").textContent=c.caseNote||"查看文章之间已收录的引用和原始实测。";
 byId("boundary").open=false;
 byId("first-proof").hidden=true;
 byId("result-trail").hidden=true;
 byId("back-to-articles").hidden=true;
 renderHero(c);renderGraph();renderDetail();
 if(state.doc)showProof(state.doc);
}
function addCase(c){
 const i=state.data.cases.findIndex(item=>item.id===c.id);
 if(i>=0){
  state.data.cases[i]=c;
  byId("cases").options[i].textContent=c.title;
  renderCase(i);return;
 }
 state.data.cases.push(c);
 const option=el("option","",c.title);
 option.value=String(state.data.cases.length-1);
 byId("cases").append(option);
 renderCase(state.data.cases.length-1);
}
function openMaterialEditor(){byId("top-compare").click();}
function showIntakeResult(result,example=false){
 importDialog.close();
 state.view="groups";
 addCase(result);
 const trail=byId("result-trail");
 const again=el("button","jump",example?"换成我的材料":"编辑这组材料");
 again.type="button";again.onclick=openMaterialEditor;
 trail.replaceChildren(again);trail.hidden=false;
 showCaseResult();
}

function setupTour(){
 const steps=[
  {target:()=>byId("open-lead"),title:"",text:"先打开这个示例案例：6 篇“实测”文章。",go:"打开",run:()=>{renderCase(0,true);showCaseResult();}},
  {target:()=>byId("hero-live"),title:"",text:"同一次测试被转述的文章归成一组，所以 6 篇其实只有 2 份独立实测。"},
  {target:()=>byId("detail")||byId("hero-live"),title:"",text:"点左边任意一篇，右边会把它和引用的出处并排放。"},
  {target:()=>byId("claim-check"),title:"",text:"展开“核对一句话”，选一句，看它的读数和出处是否一致。",run:()=>{const d=byId("claim-check");if(d)d.open=true;}},
  {target:()=>document.querySelector(".cover-page form"),title:"",text:"换个话题试试：在搜索框输入“显卡”“苹果”，或点示例词。",run:()=>window.scrollTo({top:0,behavior:"smooth"})}
 ];
 let i=-1,card=null,lit=null;
 function clear(){lit?.classList.remove("tour-lit");lit=null;}
 function stop(){clear();card?.remove();card=null;i=-1;try{localStorage.setItem("tour-seen","1");}catch{}}
 function show(n){
  i=n;clear();const s=steps[n];
  s.run&&n>0&&s.run();
  setTimeout(()=>{
   const t=s.target();if(t){lit=t;t.classList.add("tour-lit");t.scrollIntoView({block:"center",behavior:"smooth"});}
  },n>0?150:0);
  card?.remove();
  card=el("div","tour-card");card.setAttribute("role","dialog");card.setAttribute("aria-label","新手引导");
  const dots=el("span","tour-count",(n+1)+" / "+steps.length);
  const skip=el("button","tour-skip","关闭");skip.type="button";skip.onclick=stop;
  const next=el("button","tour-next",n===steps.length-1?"完成":(s.go||"下一步"));next.type="button";
  next.onclick=()=>{if(s.run&&n===0)s.run();n===steps.length-1?stop():show(n+1);};
  card.append(el("p","",s.text),dots,skip,next);
  document.body.append(card);next.focus({preventScroll:true});
 }
 byId("tour-start").onclick=()=>show(0);
 let seen=false;try{seen=localStorage.getItem("tour-seen")==="1";}catch{}
 if(!seen)setTimeout(()=>show(0),900);
}
function setupMotion(){
 if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const ease="cubic-bezier(.2,.8,.2,1)";
 document.addEventListener("click",event=>{
  const summary=event.target.closest("summary");
  const details=summary?.parentElement;
  if(!details||details.tagName!=="DETAILS"||details.dataset.moving)return;
  event.preventDefault();
  const cs=getComputedStyle(details);
  const closedHeight=summary.getBoundingClientRect().bottom-details.getBoundingClientRect().top+parseFloat(cs.paddingBottom)+parseFloat(cs.borderBottomWidth);
  const opening=!details.open;
  const from=details.offsetHeight;
  if(opening)details.open=true;
  const to=opening?details.offsetHeight:closedHeight;
  details.dataset.moving="1";details.style.overflow="hidden";
  const run=details.animate({height:[from+"px",to+"px"]},{duration:Math.min(360,180+Math.abs(to-from)*.6),easing:ease});
  run.onfinish=run.oncancel=()=>{
   if(!opening)details.open=false;
   details.style.overflow="";delete details.dataset.moving;
  };
 });
}
const TOPIC_ALIASES=[
 [/显卡|显存|gpu|英伟达|nvidia|rtx|n卡/i,["5060 Ti","5070 Ti"]],
 [/苹果|集群|雷雳|mac|m3|rdma/i,["Mac 集群"]],
 [/月|玄武岩|嫦娥|定年|岩屑/,["月背玄武岩"]]
];
function setupTopicSearch(provider){
 const form=byId("quick-topic"),input=byId("quick-query"),status=byId("quick-status"),submit=byId("quick-submit"),local=byId("quick-local");
 if(provider)submit.textContent="搜索"+provider;
 local.hidden=!provider;
 byId("library-size").hidden=Boolean(provider);
 const results=byId("hero-live");
 let request;
 function show(result){
  state.view="groups";
  addCase(result);
  status.textContent="";
  showCaseResult();
 }
 input.oninput=()=>{
  request?.abort();
  status.textContent="";
 };
 const QUOTA_NOTICE="知乎实时搜索暂时用不了，已改查本地资料。";
 let quotaOut=false;
 function searchLocal(query,notice=""){
  request?.abort();
  const library=[...localLibrary.values()];
  let docs=LocalTrace.search(query,library),shown=query,related="";
  if(!docs.length){
   for(const [pattern,candidates] of TOPIC_ALIASES){
    if(!pattern.test(query))continue;
    for(const candidate of candidates){
     docs=LocalTrace.search(candidate,library);
     if(docs.length){shown=candidate;related=`没有直接匹配「${query}」，先看相关的「${candidate}」。`;break;}
    }
    if(docs.length)break;
   }
  }
  const prefix=notice?notice+" ":"";
  if(!docs.length){status.textContent=`${prefix}本地没有「${query}」，试试下面的示例词。`;return;}
  show(LocalTrace.analyze(shown,docs));
  status.textContent=[notice,related].filter(Boolean).join(" ");
 }
 function useLocalOnly(){
  quotaOut=true;
  submit.textContent="查本地";
  local.hidden=true;
 }
 for(const chip of document.querySelectorAll("[data-example-query]")){
  chip.onclick=()=>{
   const name=chip.dataset.exampleQuery;input.value=name;
   const index=(state.data?.cases||[]).findIndex(c=>c.title.split("：")[0]===name);
   if(index>=0){renderCase(index,true);showCaseResult();return;}
   searchLocal(name,quotaOut?QUOTA_NOTICE:"");
  };
 }
 async function searchOnline(query){
  request?.abort();
  const current=new AbortController();
  request=current;
  submit.disabled=true;
  results.setAttribute("aria-busy","true");status.textContent=`正在搜索${provider}…`;
  try{
   const response=await fetch("./api/topic?"+new URLSearchParams({q:query}),{signal:current.signal});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"HTTP "+response.status);
   if(!result.case){status.textContent=result.message;return;}
   await saveMaterials(result.case.documents,query,true);
   if(!current.signal.aborted)show(LocalTrace.restoreSources(result.case,[...localLibrary.values()]));
  }catch(error){
   if(current.signal.aborted)return;
   useLocalOnly();
   request=null;
   searchLocal(query,QUOTA_NOTICE);
  }finally{
   if(request===current||request===null){
    request=null;submit.disabled=false;results.removeAttribute("aria-busy");
   }
  }
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const query=input.value.trim();
  if(query.length<2){status.textContent="输入至少两个字。";return;}
  if(provider&&!quotaOut)void searchOnline(query);
  else searchLocal(query,quotaOut?QUOTA_NOTICE:"");
 };
 byId("how-start").onclick=()=>{const lead=byId("open-lead");if(!lead.disabled)lead.click();};
 local.onclick=()=>{
  if(!form.reportValidity())return;
  const query=input.value.trim();
  if(query.length<2){status.textContent="输入至少两个字。";return;}
  searchLocal(query);
 };
}
function renderAccuracy(v){
 if(!v?.engine)return;
 const set=(id,text)=>{byId(id).textContent=text;};
 set("acc-dev",`${v.engine.tp}/${v.positive}`);
 set("acc-dev-note",`同一批题上，字符相似度基线只有 ${v.baseline.tp}/${v.positive}。题目是我们自己整理的`);
 set("acc-fp",String(v.engine.fp+(v.external?.fp||0)));
 if(v.external){
  const total=v.external.tp+v.external.fn;
  set("acc-ext",`${v.external.tp}/${total}`);
  set("acc-ext-note","规则写完后才加入的题。没带引用链接的转述我们漏掉了，没有误合并");
 }else{
  byId("acc-ext").closest(".stat").hidden=true;
 }
 byId("accuracy").hidden=false;
}
function renderEvaluation(v){
 const p=byId("metrics");p.replaceChildren();if(!v){line(p,"note","还没有评估结果。");return;}
 const wrap=el("div","table-wrap"),table=el("table","result-table");table.append(el("caption","",v.pairs+" 对已标注文章对 · 同源 "+v.positive+" 对，非同源 "+v.negative+" 对"));const head=el("thead"),h=el("tr");for(const title of ["方法","查准率","召回率","F1","误合并","漏合并"]){const cell=el("th","",title);cell.scope="col";h.append(cell);}head.append(h);table.append(head);const body=el("tbody");
 for(const [name,x] of [["基线",v.baseline],["溯源算法",v.engine]]){if(!x)continue;const r=el("tr");const rowhead=el("th","",name);rowhead.scope="row";r.append(rowhead);for(const value of [percent(x.precision),percent(x.recall),percent(x.f1),x.fp,x.fn])r.append(el("td","",value??"—"));body.append(r);}table.append(body);wrap.append(table);const full=el("details","metric-detail");full.append(el("summary","","完整指标表"),wrap);p.append(full);
 const bars=el("div","bars");bars.append(el("h3","","找回了多少对同源文章"));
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
   res.textContent=`门槛 ${t.toFixed(2)}：找回 ${tp}/${gold} 对，误合并 ${fp} 对。本工具：${v.engine.tp}/${gold} 对，误合并 ${v.engine.fp} 对。`;};
  rng.addEventListener("input",run);run();const tune=el("details","metric-detail");tune.append(el("summary","","拖动门槛试试"),ctl);bars.append(tune);
 }
 p.prepend(bars);
 const expl=el("details");expl.append(el("summary","","这些数字怎么读、怎么算"));line(expl,"note","查准率：判为同源的文章对里，真正同源的比例。召回率：所有同源文章对里，被找出来的比例。F1 是两者的综合。误合并、漏合并都按文章对计数，不是按来源计数。");p.append(expl);
 const list=el("ul","method-notes");for(const n of v.notes||[])list.append(el("li","",textValue(n)));expl.append(list);
}
function renderModelEvaluation(v){
 if(!v)return;
 const section=byId("ranker-eval"), panel=byId("ranker-metrics");section.hidden=false;byId("ranker-wrap").hidden=false;panel.replaceChildren();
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
 const card=el("section","input-source"),head=el("div","row-heading"),name=el("h4");
 const remove=el("button","","删除");remove.type="button";
 remove.onclick=()=>{
  const next=card.nextElementSibling||card.previousElementSibling;
  card.remove();renumber();next.querySelector("input").focus();
 };
 head.append(name,remove);
 const basic=el("div","fields"),extras=el("details","source-extras"),more=el("div","fields");
 extras.append(el("summary","","补充作者和类型"),more);
 for(const [key,label,tag,optional] of [["title","文章标题","input"],["url","原文链接","input"],["summary","摘录（保留文章中的引用链接）","textarea"],["kind","文章类型","select",true],["author","作者","input",true]]){
  const field=el("label","field"+(optional?"":" wide"),label),input=el(tag);
  input.name=key;input.required=!optional;
  if(key==="kind"){
   for(const [value,text] of [["unknown","不确定"],["original","作者自己的实测"],["report","转述或报道"],["repost","原样转载"]])
    input.add(new Option(text,value));
  }else if(key==="url"){
   input.type="url";input.pattern="https://.+";input.placeholder="https://…";input.maxLength=1000;
  }else input.maxLength=key==="summary"?5000:key==="author"?100:200;
  input.value=key==="kind"&&initial.kind==="mirror"?"repost":initial[key]??(key==="kind"?"unknown":"");
  field.append(input);(optional?more:basic).append(field);
 }
 card.append(head,basic,extras);fields.append(card);renumber();
}
const maxSources=20;
function renumber(){const rows=[...fields.children];rows.forEach((c,i)=>{c.querySelector("h4").textContent="文章 "+(i+1);c.querySelector("button").hidden=rows.length<=2;});byId("add-source").disabled=rows.length>=maxSources;}
function collectImportRows(){
 return [...fields.children].map(card=>({card,values:Object.fromEntries(
  [...card.querySelectorAll("[name]")].map(input=>[input.name,input.value.trim()]))}));
}
function fillAvailableRows(incoming,requireFit=false){
 const rows=collectImportRows(),filled=rows.filter(({values})=>values.title||values.url||values.author||values.summary||values.kind!=="unknown");
 const existing=new Set(filled.map(({values})=>LocalTrace.urlKey(values.url)));
 const fresh=incoming.filter(doc=>{
  const key=LocalTrace.urlKey(doc.url);
  if(existing.has(key))return false;
  existing.add(key);return true;
 });
 const capacity=maxSources-filled.length;
 if(requireFit && fresh.length>capacity)throw new Error(`当前表单还能填 ${capacity} 篇，文件里有 ${fresh.length} 篇新材料。可从资料库批量导入。`);
 if(!fresh.length||!capacity)return {added:0,remaining:fresh.length};
 const added=fresh.slice(0,capacity);
 for(const row of rows)if(!filled.includes(row))row.card.remove();
 for(const doc of added)sourceForm(doc);
 if(fields.children.length===1)sourceForm();
 return {added:added.length,remaining:fresh.length-added.length};
}
async function readMaterialsFile(file){
 let data;
 try{data=JSON.parse((await file.text()).replace(/^\uFEFF/,""));}
 catch(error){if(error instanceof SyntaxError)throw new Error("文件无法解析为 JSON。");throw error;}
 if(data?.type==="zhihu-trace-library" && data.version!==1)throw new Error("此备份版本当前无法读取。");
 const rows=Array.isArray(data)?data:data?.documents;
 if(!Array.isArray(rows)||!rows.length)throw new Error("请提供非空的材料数组或资料库备份。");
 const keys=["title","summary","url","kind","author","platform","date","topic","text","content","body","graphLabel"];
 const prepared=rows.map((row,index)=>{
  if(!row||typeof row!=="object"||Array.isArray(row))throw new Error(`第 ${index+1} 条材料需要标题、网址和摘录。`);
  const record=Object.fromEntries(keys.filter(key=>typeof row[key]==="string").map(key=>[key,row[key].trim()]));
  if(!record.title||!LocalTrace.urlKey(record.url)||!(record.summary||record.text||record.content||record.body))
   throw new Error(`第 ${index+1} 条材料缺少标题、有效网址或摘录。`);
  if(Array.isArray(row.refs))record.refs=row.refs.filter(ref=>typeof ref==="string"||ref&&typeof ref.url==="string").map(ref=>{
   if(typeof ref==="string")return ref;
   const fields=Object.fromEntries(["url","evidence","sourceUrl"].filter(key=>typeof ref[key]==="string").map(key=>[key,ref[key]]));
   if(ref.manual===true){
    fields.manual=true;
    if(typeof ref.excerpt==="string")fields.excerpt=ref.excerpt.trim().slice(0,5000);
   }
   return fields;
  });
  if(row.facts&&typeof row.facts==="object"&&!Array.isArray(row.facts))
   record.facts=Object.fromEntries(Object.entries(row.facts).filter(([,value])=>["string","number","boolean"].includes(typeof value)||
    Array.isArray(value)&&value.every(item=>["string","number","boolean"].includes(typeof item))));
  if(row.localOrigin==="web")record.localOrigin="web";
  return record;
 });
 const title=typeof data.title==="string"?data.title.trim().slice(0,100):"";
 return {title,documents:LocalTrace.prepare(prepared),backup:data?.type==="zhihu-trace-library"};
}
const standalone=Boolean(window.__TRACE_DATA__)||location.protocol==="file:";
const localLibrary=new Map();
let libraryDb;
function updateLibraryExport(){
 byId("library-size").textContent=`本地 ${localLibrary.size} 篇`;
 byId("library-export").disabled=![...localLibrary.values()].some(doc=>doc.localOrigin);
}
async function initializeLibrary(documents){
 for(const doc of documents){
  const key=LocalTrace.urlKey(doc.url);
  localLibrary.set(key,doc);
 }
 try{
  libraryDb=await new Promise((resolve,reject)=>{
   const req=indexedDB.open("zhihu-source-library",1);
   req.onupgradeneeded=()=>req.result.createObjectStore("materials");
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
  const saved=await new Promise((resolve,reject)=>{
   const req=libraryDb.transaction("materials").objectStore("materials").getAll();
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error);
  });
  for(const doc of saved)localLibrary.set(LocalTrace.urlKey(doc.url),{...doc,localOrigin:doc.localOrigin||"import"});
 }catch(error){
  libraryDb?.close();libraryDb=null;
  byId("import-status").textContent="浏览器存储不可用，新增材料仅在本页保留："+error.message;
 }
 updateLibraryExport();
}
function writeLibrary(apply){
 return new Promise((resolve,reject)=>{
  const tx=libraryDb.transaction("materials","readwrite");
  tx.oncomplete=resolve;
  tx.onabort=()=>reject(tx.error);
  try{apply(tx.objectStore("materials"));}
  catch(error){tx.abort();reject(error);}
 });
}
function libraryRecord(incoming,existing,fromWeb,preserve){
 const keep=existing?.localOrigin&&(preserve||fromWeb&&existing.localOrigin==="import");
 const [record,other]=keep?[existing,incoming]:[incoming,existing];
 const refs=record.refs||[];
 const links=new Set(refs.map(ref=>LocalTrace.urlKey(typeof ref==="string"?ref:ref.url)));
 const extra=(other?.refs||[]).filter(ref=>ref?.manual&&!links.has(LocalTrace.urlKey(ref.url)));
 return extra.length?{...record,refs:[...refs,...extra],localOrigin:"import"}:record;
}
async function saveMaterials(documents,topic,fromWeb=false,preserve=false){
 const incoming=documents.map(doc=>({...doc,topic:topic||doc.topic,localOrigin:fromWeb?"web":doc.localOrigin||"import"}));
 const records=incoming.map(doc=>libraryRecord(doc,localLibrary.get(LocalTrace.urlKey(doc.url)),fromWeb,preserve));
 let saved=false;
 if(libraryDb){
  try{
   await writeLibrary(store=>{
    incoming.forEach((doc,i)=>{
     const key=LocalTrace.urlKey(doc.url);
     const read=store.get(key);
     read.onsuccess=()=>{
      records[i]=libraryRecord(doc,read.result||localLibrary.get(key),fromWeb,preserve);
      if(records[i]!==read.result)store.put(records[i],key);
     };
    });
   });
   saved=true;
  }catch(error){byId("import-status").textContent="本地保存失败："+(error?.message||"浏览器存储不可用");}
 }
 for(const doc of records)localLibrary.set(LocalTrace.urlKey(doc.url),doc);
 updateLibraryExport();return saved;
}
function setupSearch(){
 const box=byId("official-search"),button=byId("official-search-run"),input=byId("official-query"),status=byId("official-search-status");
 box.hidden=false;
 button.onclick=async()=>{
  const query=input.value.trim();
  if(query.length<2){status.textContent="输入至少两个字。";return;}
  button.disabled=true;status.textContent="正在搜索知乎…";
  try{
   const response=await fetch("./api/search?q="+new URLSearchParams({q:query}));
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"HTTP "+response.status);
   if(!result.documents.length){status.textContent="没有匹配材料。";return;}
   const {added,remaining}=fillAvailableRows(result.documents);
   if(added&&!byId("import-title").value.trim())byId("import-title").value=query;
   status.textContent=`加入 ${added} 篇。`+(remaining?`另有 ${remaining} 篇未放进本批表单。`:"");
  }catch(error){status.textContent="查询失败："+error.message;}
  finally{button.disabled=false;}
 };
}
function downloadJSON(filename,record){
 const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:"application/json"}));
 const download=el("a");
 download.href=url;download.download=filename;
 download.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function setupZhihuCollections(trigger,onImport){
 if(document.documentElement.dataset.zhihuCollections!=="enabled")return;
 const panel=byId("zhihu-collections"),login=byId("zhihu-collection-login"),logout=byId("zhihu-collection-logout");
 const field=byId("zhihu-collection-field"),folder=byId("zhihu-collection-folder"),articles=byId("zhihu-collection-articles");
 const options=byId("zhihu-collection-options"),add=byId("zhihu-collection-add"),status=byId("zhihu-collection-status");
 let request;
 panel.hidden=false;
 function showLogin(message){
  login.hidden=false;logout.hidden=true;field.hidden=true;articles.hidden=true;
  folder.replaceChildren();options.replaceChildren();
  status.textContent=message;
 }
 async function readCollections(id){
  request?.abort();
  const current=new AbortController();
  request=current;
  articles.hidden=true;options.replaceChildren();add.disabled=true;
  if(!id)field.hidden=true;
  status.textContent=id?"正在读取收藏夹…":"正在检查知乎授权…";
  try{
   const query=id?"?"+new URLSearchParams({folder:id}):"";
   const response=await fetch("./api/zhihu/collections"+query,{signal:current.signal});
   const data=await response.json();
   if(current.signal.aborted)return;
   if(response.status===401){
    showLogin(id?data.error:"");
    return;
   }
   if(!response.ok)throw new Error(data.error);
   login.hidden=true;logout.hidden=false;
   if(!id){
    folder.replaceChildren(...data.folders.map(item=>{
     const b=el("button","sentence-option",item.title);b.type="button";b.setAttribute("role","radio");b.setAttribute("aria-checked","false");
     b.onclick=()=>{for(const x of folder.children)x.setAttribute("aria-checked",String(x===b));void readCollections(item.id);};
     return b;
    }));
    field.hidden=!data.folders.length;
    status.textContent=data.folders.length?"":"该账号没有可导入的公开收藏夹。";
    return;
   }
   for(const doc of data.documents){
    const item=el("label"),checkbox=el("input");
    checkbox.type="checkbox";
    item.append(checkbox,el("span","",doc.title));
    options.append(item);
   }
   articles.hidden=!data.documents.length;
   status.textContent=data.documents.length?"仅显示该收藏夹前 50 项中的知乎回答和文章。":"这批收藏没有带摘要的知乎回答或文章。";
   add.onclick=()=>{
    const selected=[...options.querySelectorAll("input")].flatMap((input,index)=>input.checked?[data.documents[index]]:[]);
    if(onImport(selected))panel.open=false;
   };
  }catch(error){
   if(!current.signal.aborted)status.textContent=error.message;
  }
 }
 options.onchange=()=>{add.disabled=!options.querySelector("input:checked");};
 logout.onclick=async()=>{
  request?.abort();
  logout.disabled=true;
  try{
   const response=await fetch("./api/zhihu/logout",{method:"POST"});
   if(!response.ok)throw new Error((await response.json()).error);
   showLogin("已退出项目内的知乎授权。");
  }catch(error){status.textContent=error.message;}
  finally{logout.disabled=false;}
 };
 panel.addEventListener("toggle",()=>{
  if(panel.open){if(login.hidden)void readCollections();return;}
  request?.abort();
 });
 importDialog.addEventListener("close",()=>{panel.open=false;request?.abort();});
 const url=new URL(location.href),result=url.searchParams.get("zhihu");
 if(["ready","failed","unverified"].includes(result)){
  url.searchParams.delete("zhihu");history.replaceState(history.state,"",url);
  if(result!=="ready")showLogin(result==="unverified"?"知乎回调缺少有效的授权校验信息，本次授权未生效。":"知乎授权交换失败，请重新登录。");
  trigger.click();
  panel.open=true;panel.querySelector("summary").focus();
 }
 return panel;
}
function setupImport(){
 const trigger=byId("top-compare"),detailed=byId("import-form"),paste=byId("paste-form");
 const status=byId("import-status"),pasteStatus=byId("paste-status");
 const pasteInputs=[byId("paste-first"),byId("paste-second")],showFields=byId("show-fields"),showPaste=byId("enter-materials");
 const submits=[byId("analyze"),byId("paste-submit")];
 const [firstPaste,secondPaste]=pasteInputs,referenceContext=byId("reference-context");
 const referenceDrafts=new Map(),pasteHelp=byId("paste-help");
 const importHelp=pasteHelp.textContent;
 let analysisRequest,reference,collectionPanel;
 function activeInput(){
  return detailed.hidden?pasteInputs[0]:fields.querySelector("[name=title]");
 }
 function showMode(isDetailed){
  if(isDetailed&&!fields.children.length){sourceForm();sourceForm();}
  detailed.hidden=!isDetailed;paste.hidden=isDetailed;
  showFields.hidden=isDetailed;showPaste.hidden=!isDetailed;
 }
 function setReferenceMode(context){
  const isReference=Boolean(context);
  firstPaste.closest("label").hidden=isReference;firstPaste.disabled=isReference;
  referenceContext.hidden=!isReference;
  referenceContext.textContent=isReference?`当前文章 · ${context.article.title}`:"";
  byId("import-heading").textContent=isReference?"补充出处":"粘贴文章";
  byId("paste-second-label").textContent=isReference?"出处网址和摘录":"第二篇材料";
  pasteHelp.textContent=isReference?"第一行贴出处的网址，下一行贴要核对的原文。":importHelp;
  byId("import-modes").hidden=isReference;
  byId("file-exchange").hidden=isReference;
  if(collectionPanel)collectionPanel.hidden=isReference;
  byId("example").hidden=isReference;
  byId("paste-submit").textContent=isReference?"保存出处":"分析两篇材料";
  secondPaste.removeAttribute("aria-invalid");pasteStatus.textContent="";
 }
 importDialog.addEventListener("close",()=>{
  analysisRequest?.abort();
  if(!reference)return;
  const {key,previousDraft,previousDetailed}=reference;
  if(secondPaste.value.trim())referenceDrafts.set(key,secondPaste.value);
  else referenceDrafts.delete(key);
  secondPaste.value=previousDraft;
  reference=null;
  setReferenceMode(null);showMode(previousDetailed);
 });
 trigger.disabled=false;
 if(state.data.searchProvider==="知乎")setupSearch();
 trigger.onclick=()=>{
  status.textContent="";pasteStatus.textContent="";
  importDialog.showModal();activeInput().focus();
 };
 document.addEventListener("click",event=>{
  const button=event.target.closest("[data-add-reference]");
  if(!button)return;
  const article=state.doc,key=LocalTrace.urlKey(article.url);
  reference={sourceCase:state.case,article,key,location:button.dataset.addReference,
   previousDraft:secondPaste.value,previousDetailed:!detailed.hidden};
  showMode(false);setReferenceMode(reference);
  secondPaste.value=referenceDrafts.get(key)||"";
  importDialog.showModal();secondPaste.focus();
 });
 showMode(false);
 byId("close-import").onclick=()=>importDialog.close();
 showFields.onclick=()=>{showMode(true);focusSection(activeInput());};
 showPaste.onclick=()=>{showMode(false);focusSection(activeInput());};
 byId("add-source").onclick=()=>{sourceForm();fields.lastElementChild.querySelector("input").focus();};
 byId("example").onclick=()=>{
  const sample=state.data.cases[0];
  const documents=sample.groups[0].documents.slice(0,2).map(id=>sample.documents.find(doc=>doc.id===id));
  showIntakeResult(LocalTrace.analyze("两篇文章，一次实测",documents),true);
 };
 byId("library-export").onclick=()=>downloadJSON("知乎案例溯源资料库.json",{type:"zhihu-trace-library",version:1,
  documents:[...localLibrary.values()].filter(doc=>doc.localOrigin)});
 byId("import-file").onchange=async event=>{
  const input=event.target,file=input.files[0];
  if(!file)return;
  const feedback=detailed.hidden?pasteStatus:status;
  input.disabled=true;
  try{
   const {title,documents,backup}=await readMaterialsFile(file);
   if(backup){
    const fresh=documents.filter(doc=>{
     const existing=localLibrary.get(LocalTrace.urlKey(doc.url));
     return !existing?.localOrigin||libraryRecord(doc,existing,false,true)!==existing;
    });
    if(!fresh.length){feedback.textContent="备份中的材料已在本地资料库。";return;}
    const saved=await saveMaterials(fresh,title,false,true);
    feedback.textContent=`已恢复 ${fresh.length} 篇，关闭后可在本地搜索。`+(saved?"":" 本次载入保留在当前页面。");
    return;
   }
   const entries=documents.map(doc=>{
    const [visible]=LocalTrace.prepare([{title:doc.title,url:doc.url,summary:doc.summary}]);
    const existing=new Set(visible.refs.map(ref=>LocalTrace.urlKey(ref.url)));
    const missing=doc.refs.filter(ref=>!existing.has(LocalTrace.urlKey(ref.url)));
    const summary=doc.summary+(missing.length?"\n出处："+missing.map(ref=>ref.url).join(" "):"");
    if(!doc.url.startsWith("https://")||doc.url.length>1000||doc.title.length>200||doc.author?.length>100||summary.length>5000)
     throw new Error("「"+doc.title+"」超出表单的长度或 HTTPS 要求。");
    return {...doc,summary};
   });
   showMode(true);
   const {added}=fillAvailableRows(entries,true);
   if(added && title && !byId("import-title").value.trim())byId("import-title").value=title;
   status.textContent=added?`已填写 ${added} 篇，可修改后再分析。`:"文件中的材料已在表单。";
  }catch(error){(detailed.hidden?pasteStatus:status).textContent="文件读取失败："+error.message;}
  finally{input.value="";input.disabled=false;}
 };
 async function analyzeImport(rows,title,feedback){
  if(analysisRequest)return;
  const links=new Set();
  for(const {input,doc} of rows){
   const key=LocalTrace.urlKey(doc.url);
   if(links.has(key)){
    feedback.textContent="两篇用了同一原文链接。";
    focusSection(input);return;
   }
   links.add(key);
  }
  const request=new AbortController();analysisRequest=request;
  for(const button of submits)button.disabled=true;
  feedback.textContent="正在比对出处…";
  try{
   const documents=rows.map(({doc})=>doc);
   let result;
   if(standalone || !navigator.onLine)result=LocalTrace.analyze(title,documents);
   else{
    const response=await fetch("./api/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,documents}),signal:request.signal});
    result=await response.json();
    if(!response.ok)throw new Error(result.error||"HTTP "+response.status);
   }
   if(request.signal.aborted||!importDialog.open)return;
   await saveMaterials(result.documents,title);
   if(!request.signal.aborted&&importDialog.open)showIntakeResult(result);
  }catch(error){
   if(!request.signal.aborted)feedback.textContent="分析失败："+error.message;
  }finally{
   if(analysisRequest===request){
    analysisRequest=null;
    for(const button of submits)button.disabled=false;
   }
  }
 }
 async function saveReference(source){
  const context=reference;
  byId("paste-submit").disabled=true;
  try{
   const {result,records}=LocalTrace.attachSource(context.sourceCase,context.article.id,source);
   const saved=await saveMaterials(records,result.title);
   if(reference!==context||!importDialog.open)return;
   const index=state.data.cases.findIndex(item=>item.id===result.id);
   state.data.cases[index]=result;
   if(state.case.id===result.id)renderCase(index);
   secondPaste.value="";
   importDialog.close();
   if(state.case.id!==result.id)return;
   pickDoc(context.article.id);
   const placement=context.location==="hero"?byId("first-proof-detail"):byId("document-relations");
   if(context.location==="hero"){
    const added=result.documents.find(doc=>LocalTrace.urlKey(doc.url)===LocalTrace.urlKey(source.url));
    showProof(state.doc,true,added.id);
   }
   else showInspector(placement);
   if(!saved){
    const feedback=el("p",context.location==="hero"?"proof-basis":"note","本页已添加，浏览器未保存。");
    feedback.setAttribute("role","status");placement.after(feedback);
   }
  }catch(error){
   if(reference!==context)return;
   secondPaste.setAttribute("aria-invalid","true");pasteStatus.textContent=error.message;focusSection(secondPaste);
  }finally{byId("paste-submit").disabled=false;}
 }
 detailed.onsubmit=event=>{
  event.preventDefault();
  const rows=collectImportRows().map(({card,values})=>({input:card.querySelector("[name=url]"),doc:values}));
  void analyzeImport(rows,byId("import-title").value.trim()||"我的材料",status);
 };
 for(const input of pasteInputs)input.oninput=()=>{
  input.removeAttribute("aria-invalid");
  if(!analysisRequest)pasteStatus.textContent="";
 };
 paste.onsubmit=event=>{
  event.preventDefault();
  const rows=[];
  for(const input of reference?[secondPaste]:pasteInputs){
   try{rows.push({input,doc:PasteImport.parse(input.value)});}
   catch(error){
    input.setAttribute("aria-invalid","true");
    pasteStatus.textContent=error.message;focusSection(input);return;
   }
  }
  if(reference){void saveReference(rows[0].doc);return;}
  void analyzeImport(rows,"我的两篇文章",pasteStatus);
 };
 collectionPanel=setupZhihuCollections(trigger,rows=>{
  showMode(true);
  const {added,remaining}=fillAvailableRows(rows);
  status.textContent=added?`已填入 ${added} 篇，可修改后再分析。`:"所选文章已在表单。";
  if(remaining)status.textContent=(added?status.textContent:"")+`当前表单最多 ${maxSources} 篇，有 ${remaining} 篇未填入。`;
  if(added||remaining)focusSection(activeInput());
  else byId("zhihu-collection-status").textContent=status.textContent;
  return added>0||remaining>0;
 });
}
async function load(){
 const status=byId("status");try{
 const data=window.__TRACE_DATA__??await (async()=>{const res=await fetch("./api/workbench",{headers:{Accept:"application/json"}});if(!res.ok)throw new Error("HTTP "+res.status);return res.json();})();
 if(!Array.isArray(data.cases)||!data.cases.length)throw new Error("暂无案例");
 state.data=data;
 state.sampleCount=data.cases.length;
 await initializeLibrary(data.library);
 const samples=byId("sample-links");
 function openEdition(index){
  renderCase(index,true);
  showCaseResult();
 }
 const strip=byId("case-strip");
 const stripText=data.cases.map(c=>c.title.split("：")[0]).join("　✳　");
 for(let copy=0;copy<2;copy++)strip.append(el("span","",stripText+"　✳　"));
 data.cases.forEach((c,i)=>{
  byId("cases").add(new Option(c.title,String(i)));
  const name=c.title.split("：")[0];
  const button=el("button","edition");
  button.type="button";button.dataset.caseIndex=String(i);button.dataset.cover=c.id;
  button.setAttribute("aria-label",name);button.setAttribute("aria-controls","hero-live");
  const art=el("span","sleeve-art");art.setAttribute("aria-hidden","true");
  const caption=el("span","sleeve-caption");
  caption.append(el("strong","",name),el("small","",c.documents.length+" 篇文章 ↘"));
  button.append(art,caption);
  button.onclick=()=>openEdition(i);
  samples.append(button);
 });
 const lead=byId("open-lead"),first=data.cases[0];
 lead.dataset.cover=first.id;
 byId("lead-title").textContent=first.title;
 byId("lead-count").textContent=`${first.stats.documents} 篇文章 → ${first.stats.experiments} 组实测来源`;
 lead.disabled=false;
 lead.onclick=()=>openEdition(0);
 byId("cases").addEventListener("change",e=>renderCase(Number(e.target.value)));
 for(const [button,view] of [["group-view","groups"],["list-view","list"]])byId(button).addEventListener("click",()=>{state.view=view;renderGraph();});
 byId("app").hidden=false;
 setupImport();setupTopicSearch(data.searchProvider);setupMotion();setupTour();
 byId("topic-search").hidden=false;
 samples.hidden=false;
 byId("first-proof-next").onclick=()=>showInspector();
 byId("detail").addEventListener("click",event=>{const p=event.target.closest(".detail-summary");if(p)p.classList.toggle("open");});
 byId("proof-spread").addEventListener("click",event=>{const page=event.target.closest(".proof-passage");if(page&&!event.target.closest("a"))page.classList.toggle("open");});
 byId("back-to-articles").onclick=()=>{
  const selected=byId("graph").querySelector("[aria-pressed=true]");
  focusSection(selected||byId("evidence-heading"),"center");
 };
 addEventListener("resize",()=>positionCaseIndicator());
 void document.fonts.ready.then(()=>positionCaseIndicator());
 renderCase(0);
 renderEvaluation(data.evaluation);
 renderAccuracy(data.evaluation);
 renderModelEvaluation(data.modelEvaluation);
 status.hidden=true;
 }catch(err){status.textContent="加载失败："+err.message+"。";}
}
load();
