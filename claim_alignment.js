(() => {
  "use strict";

  const units = [
    ["speed", 1, "tokens?\\s*/\\s*s|toks?\\s*/\\s*s|词元每秒"],
    ["fps", 1, "fps|帧每秒"],
    ["percentPoint", 1, "个百分点|percentage points?"],
    ["percent", 1, "%|％|percent(?:age)?(?:\\b)"],
    ["temperature", 1, "°\\s*C|℃|摄氏度"],
    ["angle", 1, "degrees?\\b|°|度"],
    ["time", 0.001, "ms\\b|milliseconds?\\b|毫秒"],
    ["time", 3600, "hours?\\b|小时"],
    ["time", 60, "minutes?\\b|分钟"],
    ["time", 1, "seconds?\\b|sec\\b|s\\b|秒"],
    ["year", 1e8, "亿年"], ["year", 1e6, "百万年"], ["year", 1e4, "万年"], ["year", 1, "年"],
    ["cost", 1, "元|人民币"],
    ["power", 1000, "kW\\b|千瓦"], ["power", 1, "watts?\\b|W\\b|瓦"],
    ["memory", 1e9, "GB\\b"], ["memory", 1e6, "MB\\b"], ["memory", 1e12, "TB\\b"],
    ["concentration", 0.001, "[μµu]g\\s*/\\s*l|微克每升"], ["concentration", 1, "mg\\s*/\\s*l|毫克每升"],
    ["mass", 1e3, "kg\\b|千克|公斤"], ["mass", 1, "克|grams?\\b|g\\b"],
    ["length", 1e3, "kilomet(?:er|re)s?\\b|km\\b|千米|公里"], ["length", 0.01, "cm\\b|厘米"],
    ["length", 1, "met(?:er|re)s?\\b|m\\b|米"], ["count", 1, "颗|枚|份样本|件样品"]
  ];
  const unitPatterns = units.map(([type, scale, pattern]) => ({type, scale, regex: new RegExp("^(?:" + pattern + ")", "i")}));
  const percentRoles = [
    ["success", /success|通过率|成功率/i], ["accuracy", /accuracy|准确率|正确率/i],
    ["grade", /grade|坡比|坡度/i], ["improvement", /提升|提高|增长|增幅|降低|下降|improvement|speedup|increase|decrease/i],
    ["efficiency", /efficiency|效率/i], ["humidity", /湿度|humidity/i], ["recall", /recall|召回率/i],
    ["coverage", /覆盖率|coverage/i]
  ];
  const scopedRoles = {
    year: [["event_age", /距今|年龄|年代|定年|形成于|形成於|age|dated/i],
           ["duration", /持续|历时|耗时|寿命|用时|间隔|工龄|年限|duration|lasted/i]],
    temperature: [["water", /水温|water temperature/i],["air", /气温|空气温度|air temperature/i],
                  ["surface", /表面温度|surface temperature/i],["body", /体温|body temperature/i]],
    memory: [["vram", /显存|vram/i], ["ram", /内存|系统内存|system memory|\bram\b/i]],
    time: [["latency", /延迟|时延|响应时间|latency/i], ["charge", /充电时间|charge time/i],
           ["duration", /耗时|时长|用时|持续|duration|elapsed|飞行时间/i]],
    length: [["depth", /深度|水深|depth/i], ["height", /高度|海拔|高程|altitude|height/i],
             ["distance", /距离|里程|distance|跨度|span/i], ["width", /宽度|width/i]],
    concentration: [["oxygen", /溶解氧|dissolved oxygen/i], ["lead", /铅|lead/i], ["nitrogen", /总氮|氮浓度|nitrogen/i],
                    ["salinity", /盐度|盐分|salinity/i]],
    percent: percentRoles, percentPoint: percentRoles
  };
  const scopes = [
    ["engine", /\b(?:vllm|llama\.cpp|hibana|ollama|tensorrt(?:-llm)?|mlx|exo)\b/gi],
    ["model", /\b(?:gpt[- ]?[0-9][a-z0-9.]*|(?:deepseek|qwen|gemma|mistral|nemotron|llama(?!\.cpp))(?:[- ]?(?:v?\d+(?:\.\d+)*|r\d+)(?:-[a-z0-9]+)*)?)/gi],
    ["gpu", /(?:rtx\s*)?[345]0[56789]0(?:\s*ti)?|jetson(?: agx)? thor|dgx spark|gb10|\b[ah]100\b/gi],
    ["version", /(?:\bversion\s*|\bbuild\s+|版本\s*|\bv)(\d+(?:\.\d+)+)/gi],
    ["nodes", /(?:单|双|[一二两三四五六七八九十\d]+)\s*节点|\b\d+\s*nodes?\b/gi],
    ["stat", /平均|中位数?|峰值|最大值?|最小值?|average|mean|median|peak|maximum|minimum/gi],
    ["environment", /室内|室外|indoor|outdoor/gi],
    ["load", /空载|满载|满负荷|idle|full load/gi],
    ["station", /(?:[A-Z]\d?|[东南西北]岸?)站/g],
    ["date", /(?:19|20)\d{2}(?=年)/g]
  ];
  const scopeAliases = {单:"1",一:"1",双:"2",两:"2",二:"2",三:"3",四:"4",五:"5",六:"6",七:"7",八:"8",九:"9",十:"10",
    average:"平均",mean:"平均",median:"中位",中位数:"中位",peak:"峰值",maximum:"最大",minimum:"最小",最大值:"最大",最小值:"最小",
    indoor:"室内",outdoor:"室外",idle:"空载",fullload:"满载",满负荷:"满载",gb10:"dgxspark",jetsonagxthor:"jetsonthor"};
  const operators = {ge:"至少|不低于|不少于|大于等于|at least|≥|>=",le:"至多|不超过|不高于|小于等于|at most|≤|<=",
    gt:"超过|大于|高于|more than|over|>",lt:"少于|小于|低于|less than|under|<",
    approx:"大约|接近|约为|约|近|approximately|about|around|≈|~"};
  const segmenter = new Intl.Segmenter("zh", {granularity:"word"});
  const stop = new Set("测量 测试 研究 报道 原文 结果 其中 显示 记录 达到 数据 测得 分别 表示 对应 使用 进行 为了 测试 的 是 了 在 和 与 以及 the and for were was with from that of report recorded".split(" "));

  function sentences(value) {
    const text = String(value || ""), result = [];
    let start = 0;
    function add(end) {
      while (start < end && /\s/.test(text[start])) start++;
      while (end > start && /\s/.test(text[end-1])) end--;
      if (end > start) result.push({text:text.slice(start,end),start,end});
    }
    for (let i=0;i<text.length;i++) {
      const ch = text[i];
      if (!/[。！？!?；;\n]/.test(ch) && !(ch==="." && (!text[i+1] || /\s/.test(text[i+1])))) continue;
      let end=i+1;
      while (end<text.length && /[。！？!?；;”’」』]/.test(text[end])) end++;
      add(end);start=end;i=end-1;
    }
    add(text.length);
    return result;
  }

  function scopeValues(text) {
    const matches = [];
    for (const [key, regex] of scopes) {
      for (const m of text.matchAll(regex)) {
        let value=(m[1] || m[0]).toLowerCase().replace(/\s+/g,"");
        if (key==="nodes") value=value.replace(/节点|nodes?$/,"");
        if (key==="gpu") value=value.replace(/^rtx/,"");
        if (key==="model") value=value.replace(/-/g,"");
        matches.push({key,value:scopeAliases[value] || value,start:m.index,end:m.index+m[0].length,kind:"scope"});
      }
    }
    return matches;
  }

  function roleOf(family, clause, position) {
    const options = scopedRoles[family];
    if (!options) return family;
    const matches = [];
    for (const [role, pattern] of options) {
      for (const m of clause.matchAll(new RegExp(pattern.source,"gi"))) {
        const distance = Math.max(0,m.index-position,position-m.index-m[0].length);
        if (distance<=28) matches.push({role,distance});
      }
    }
    matches.sort((a,b)=>a.distance-b.distance);
    return matches[0]?.role || "";
  }

  function qualifier(text, at, end) {
    const before=text.slice(0,at),after=text.slice(end);
    for (const [op,pattern] of Object.entries(operators)) {
      const m=before.match(new RegExp("(?:"+pattern+")(?:为|為|是|达到)?\\s*$","i"));
      if (m) return {op,span:{start:m.index,end:at,kind:"qualifier"}};
    }
    const suffix=after.match(/^\s*(以上|以下|左右)/);
    if (suffix) return {op:{以上:"ge",以下:"le",左右:"approx"}[suffix[1]],span:{start:end,end:end+suffix[0].length,kind:"qualifier"}};
    return {op:"eq"};
  }

  function measurements(text) {
    const clauses=[...text.matchAll(/(?:[^，,、；;。！？!?]|,(?=\d{3}(?:\D|$)))+/g)];
    const frames=scopeValues(text), measures=[], bare=[];
    for (const m of text.matchAll(/(?<![\w.])[-+]?\d+(?:,\d{3})*(?:\.\d+)?/g)) {
      const at=m.index,endNum=at+m[0].length;
      const suffix=text.slice(endNum),space=suffix.length-suffix.trimStart().length;
      const unit=unitPatterns.find(item=>item.regex.test(suffix.slice(space)));
      if (!unit && /^[a-zA-Z\d_.]/.test(suffix)) continue;
      if (unit?.type==="year" && unit.scale===1 && /^(?:19|20)\d\d$/.test(m[0])) continue;
      const clause=clauses.find(c=>at>=c.index && at<c.index+c[0].length);
      if (!clause) continue;
      const local=frames.filter(f=>f.start>=clause.index && f.start<clause.index+clause[0].length);
      if (local.some(f=>at>=f.start && at<f.end)) continue;
      const context=new Map();
      for (const frame of local) {
        const old=context.get(frame.key);
        if (!old || Math.abs(frame.end-at)<Math.abs(old.end-at)) context.set(frame.key,frame);
      }
      if (!context.has("engine") && text[clause.index-1]==="、") {
        const previous=frames.filter(f=>f.key==="engine" && f.end<=clause.index).pop();
        if (previous) context.set("engine",previous);
      }
      for (const key of ["engine","nodes","gpu","model"]) {
        const values=frames.filter(frame=>frame.key===key);
        if (!context.has(key) && values.length && new Set(values.map(f=>f.value)).size===1) context.set(key,values[0]);
      }
      const unitText=unit?.regex.exec(suffix.slice(space))?.[0] || "";
      const end=endNum+(unit?space+unitText.length:0),value=Number(m[0].replaceAll(",",""));
      const q=qualifier(text,at,end);
      const role=unit?.type==="year" && /^\s*(?:前|以前|ago)/i.test(text.slice(end)) ? "event_age" :
        (unit?roleOf(unit.type,clause[0],at-clause.index):"");
      const measure={family:unit?.type,role,value:value*(unit?.scale || 1),
        display:text.slice(at,end),start:at,end,op:q.op,qualifier:q.span,context};
      if (unit) measures.push(measure);
      else if (context.has("nodes") && /\d\.\d/.test(m[0])) bare.push(measure);
    }
    const dimensions=new Set(measures.map(m=>m.family));
    if (dimensions.size===1 && dimensions.has("speed")) {
      for (const m of bare) measures.push({...m,family:"speed",role:"speed",inferred:true});
    }
    return measures.sort((a,b)=>a.start-b.start);
  }

  function words(text) {
    const cleaned=text.normalize("NFKC").toLowerCase().replace(/https?:\/\/\S+|[-+]?\d+(?:\.\d+)?/g," ");
    return new Set([...segmenter.segment(cleaned)].filter(s=>s.isWordLike && s.segment.length>1 && !stop.has(s.segment)).map(s=>s.segment));
  }

  function pairing(a,b) {
    const common=[],different=[],missing=[];
    for (const key of new Set([...a.context.keys(),...b.context.keys()])) {
      const left=a.context.get(key),right=b.context.get(key);
      if (!left && key==="model") continue;
      if (!left || !right) missing.push(key);
      else if (left.value===right.value) common.push(key);
      else different.push(key);
    }
    const same=a.family===b.family && a.role && a.role===b.role;
    const equal=Math.abs(a.value-b.value)<=Math.max(1,Math.abs(a.value),Math.abs(b.value))*1e-10;
    const score=(same?18:0)+4*common.length-12*different.length-3*missing.length+(equal?1:0);
    return {a,b,common,different,missing,same,equal,score};
  }

  function highlights(measures) {
    const ranges=[];
    for (const m of measures) {
      ranges.push({start:m.start,end:m.end,kind:"value"});
      if (m.qualifier) ranges.push(m.qualifier);
      for (const {start,end} of m.context.values()) ranges.push({start,end,kind:"scope"});
    }
    ranges.sort((a,b)=>a.start-b.start || b.end-a.end);
    return ranges.filter((r,i)=>!i || ranges.slice(0,i).every(p=>r.start>=p.end));
  }

  function recomputeIncrease(query, measures, aligned) {
    const rates=aligned.filter(p=>p.a.family==="speed"), percent=measures.find(m=>m.family==="percent" && m.role==="improvement");
    if (measures.length!==3 || !percent || rates.length!==2 || !["eq","approx"].includes(percent.op)) return null;
    const [baseline,current]=rates;
    if (!/(?:从|由|\bfrom\b)/i.test(query.slice(0,baseline.a.start)) ||
        !/(?:到|至|\bto\b)/i.test(query.slice(baseline.a.end,current.a.start)) ||
        !/(?:提升|提高|增长|增幅|increas)/i.test(query) || percent.start<current.a.end) return null;
    if (baseline.a.value<=0 || baseline.b.start===current.b.start || current.a.value<=baseline.a.value) return null;
    if (rates.some(p=>!p.same || !p.equal || p.a.op!=="eq" || p.b.op!=="eq" || p.different.length || p.missing.length)) return null;
    if (baseline.b.context.get("model")?.value!==current.b.context.get("model")?.value) return null;
    const distinct=["engine","nodes","gpu"].some(k=>baseline.a.context.has(k) && current.a.context.has(k) &&
      baseline.a.context.get(k).value!==current.a.context.get(k).value);
    if (!distinct) return null;
    const raw=(current.b.value-baseline.b.value)/baseline.b.value*100;
    const decimals=Math.min(8,percent.display.match(/\.(\d+)/)?.[1].length || 0);
    const rounded=Number(raw.toFixed(decimals)),equal=Math.abs(rounded-percent.value)<1e-8;
    return {status:equal?"supported":"changed",label:equal?"增幅可复算":"增幅复算不符",
      reason:"("+current.b.value+" − "+baseline.b.value+") ÷ "+
        baseline.b.value+" × 100% = "+raw.toFixed(Math.max(2,decimals))+"%，句中写作 "+percent.display+"。",
      calculation:{baseline:baseline.b.value,current:current.b.value,calculated:raw,claimed:percent.value}};
  }

  function prepareText(text) {
    const visible=text.replace(/https?:\/\/[^\s<>，。；）】]+/gi,url=>" ".repeat(url.length))
      .replace(/[０-９．＋－％]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xfee0));
    const measures=measurements(visible);
    for (const measure of measures) measure.display=text.slice(measure.start,measure.end);
    return {text, measures, words:words(visible), spans:highlights(measures)};
  }

  function alignSentence(claim, source) {
    const query=claim.text,candidate=source.text,left=claim.measures,right=source.measures,a=claim.words,b=source.words;
    const overlap=[...a].filter(w=>b.has(w));
    const lexical=overlap.length/Math.max(1,Math.sqrt(a.size*b.size));
    const pairs=[];
    let ambiguousReading=false;
    for (const m of left) {
      const available=right.filter(n=>n.family===m.family).map(n=>pairing(m,n)).sort((x,y)=>y.score-x.score);
      if (available.length) {
        const first=available[0];
        if (first.same && available.slice(1).some(p=>p.same && p.b.value!==first.b.value &&
            p.score-Number(p.equal)===first.score-Number(first.equal))) ambiguousReading=true;
        pairs.push(first);
      }
    }
    const related=pairs.filter(p=>p.same);
    const metricWords=/^(?:tokens?|toks?|fps|ms|watts?|seconds?|percent|power|speed|duration|accuracy|latency|功率|效率|距离|高度|深度|长度|速度|耗时|年龄|温度|浓度|内存|显存|时长|潜伏期|成功率|准确率|正确率|延迟|价格|样本|测量值)$/i;
    const subject=overlap.some(w=>!metricWords.test(w)) || related.some(p=>p.common.length>0);
    const exact=query.trim()===candidate.trim() && query.trim().length>=5;
    const base=lexical*10 + related.length*6 + related.reduce((n,p)=>n+p.common.length*3,0);
    const reading=related.map(p=>[p.b.family,p.b.role,p.b.op,p.b.value,
      [...p.b.context].map(([k,v])=>k+"="+v.value).sort().join(",")].join(":")).sort().join("|");
    const scopeKey=related.map(p=>[p.b.family,p.b.role,[...p.b.context].map(([k,v])=>k+"="+v.value).sort().join(",")].join(":")).sort().join("|");
    const result={rank:base,reading,scopeKey,lexical,leftSpans:claim.spans,rightSpans:highlights(pairs.map(p=>p.b)),
      status:"uncertain",label:"相关片段",reason:"找到相关片段，但读数没有对上。"};
    const computed=!ambiguousReading && recomputeIncrease(query,left,related);
    if (computed) return {...result,...computed,rank:base+24,rightSpans:highlights(related.map(p=>p.b))};
    if (exact && left.some(m=>!m.role)) return {...result,rank:base+20,label:"原句相同，指标未写明",reason:"该数字的指标未标明。"};
    if (exact) return {...result,rank:base+30,status:"supported",label:"原句一致",reason:"出处收录了同一句。"};
    if (!subject && !pairs.some(p=>p.equal)) return null;
    if (!left.length) return lexical>=0.30 && overlap.length>=2?result:null;
    if (!related.length) {
      const growth=left.find(m=>m.family==="percent" && m.role==="improvement" && ["eq","approx"].includes(m.op));
      if (growth && !pairs.some(p=>p.same))
        return {...result,label:"只写了增幅，没写读数",reason:"这句话只给出增幅 "+growth.display+"，没有写出两个对比读数，不能直接对上。到“换基准，复算增幅”选一个基准，用出处的读数重新算。"};
      if (!pairs.length || (!pairs.some(p=>p.equal) && lexical<0.30)) return null;
      return {...result,label:"口径对不上",reason:"两句涉及不同或未标明的指标。"};
    }
    if (!subject) return null;
    if (ambiguousReading) return {...result,label:"多项读数待区分",reason:"同一出处给出多组匹配读数。"};
    if (related.length!==left.length || new Set(related.map(p=>p.b.start)).size!==related.length)
      return {...result,label:"仅部分读数可对齐",reason:"出处覆盖了其中部分读数。"};
    if (related.some(p=>p.different.length)) {
      const differences=related.flatMap(p=>p.different.map(key=>{
        const leftScope=p.a.context.get(key),rightScope=p.b.context.get(key);
        return query.slice(leftScope.start,leftScope.end)+" ／ "+candidate.slice(rightScope.start,rightScope.end);
      }));
      return {...result,label:"测量条件不同",reason:[...new Set(differences)].join("、")+"。"};
    }
    if (related.some(p=>p.missing.length))
      return {...result,label:"条件对不上",reason:"两侧列出的测量条件不全。"};
    const quantifier=/全部|所有|均为|均是|无一例外|\ball\b|\bevery\b/i;
    if (quantifier.test(query)!==quantifier.test(candidate))
      return {...result,label:"范围不同",reason:"两句的样本范围不同。"};
    const negation=/并非|未能|未达到|不适用|没有|并不|不能|\bnot\b|\bnever\b/i;
    if (negation.test(query)!==negation.test(candidate))
      return {...result,label:"一肯定一否定",reason:"两句的肯定与否定表述不同。"};
    if (related.some(p=>p.a.op!==p.b.op))
      return {...result,status:"changed",label:"限定词变化",reason:"比较符或近似限定发生变化。"};
    const changed=related.filter(p=>!p.equal);
    if (changed.some(p=>p.a.op!=="eq"))
      return {...result,label:"近似值与读数不同",reason:"两句给出的阈值或近似读数不同。"};
    if (changed.length) return {...result,status:"changed",label:"数值不同",reason:"当前句／出处读数　"+changed.map(p=>p.a.display+" / "+p.b.display).join("、")+"。"};
    return {...result,status:"supported",label:"读数一致",reason:"读数、单位和写明的条件可对齐。"};
  }

  function pathsFrom(c, start) {
    const docs=new Map(c.documents.map(d=>[d.id,d])),edges=new Map();
    for (const doc of c.documents) edges.set(doc.id,new Map());
    for (const e of c.edges || []) {
      if (!["reference","derived"].includes(e.relation) || !docs.has(e.from) || !docs.has(e.to)) continue;
      edges.get(e.from).set(e.to,{from:e.from,to:e.to,evidence:(e.reasons || []).join("；") || e.label,sourceUrl:e.sourceUrl || docs.get(e.from).url,
        ...(e.manual ? {manual:true,excerpt:e.excerpt} : {})});
    }
    const key=url=>typeof url==="string" && /^https?:\/\//i.test(url) ? (globalThis.LocalTrace?.urlKey(url) ?? url) : "";
    const urls=new Map(c.documents.map(d=>[key(d.url),d.id]));
    for (const doc of c.documents) {
      for (const ref of doc.refs || []) {
        if (!ref) continue;
        const target=urls.get(key(typeof ref==="string"?ref:ref.url));
        if (target && ref && key(typeof ref==="string"?ref:ref.url) && target!==doc.id) edges.get(doc.id).set(target,{from:doc.id,to:target,
          evidence:ref.evidence || "材料明确列出这个来源网址。",sourceUrl:ref.sourceUrl || doc.url,
          ...(ref.manual ? {manual:true,excerpt:ref.excerpt} : {})});
      }
    }
    const paths=new Map([[start,[]]]),queue=[start];
    for (const id of queue) for (const edge of edges.get(id)?.values() || []) {
      if (paths.has(edge.to)) continue;
      paths.set(edge.to,[...paths.get(id),edge]);queue.push(edge.to);
    }
    paths.delete(start);
    return paths;
  }

  function sourceFields(doc) {
    const seen=new Set();
    return ["summary","text","content","body","title"].filter(field=>{
      if (typeof doc[field]!=="string" || !doc[field] || seen.has(doc[field])) return false;
      seen.add(doc[field]);return true;
    });
  }

  function documentSentences(doc, excerpt) {
    const seen=new Set(),records=[];
    for (const origin of excerpt?["excerpt"]:sourceFields(doc)) {
      for (const sentence of sentences(excerpt||doc[origin])) {
        const key=sentence.text.normalize("NFKC").replace(/\s+/g," ").replace(/[.!。！；;]+$/u,"").trim();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        records.push({...sentence,origin});
      }
    }
    return records;
  }

  function searchKeys(prepared) {
    return new Set(["text:"+prepared.text,...[...prepared.words].map(w=>"word:"+w),...prepared.measures.map(m=>"unit:"+m.family)]);
  }

  function prepareSources(c,start) {
    const paths=pathsFrom(c,start.id),index=new Map(),texts=new Map();
    const setupSignals=new Set((start.signals || []).filter(signal=>/^(gpu|rig|model|probe):/.test(signal)));
    for (const doc of c.documents) {
      const path=paths.get(doc.id);
      if (!path) continue;
      const signalTieBreak=(doc.signals || []).some(signal=>setupSignals.has(signal))?0.1:0;
      for (const sentence of documentSentences(doc,path.at(-1).excerpt)) {
        if (!texts.has(sentence.text)) texts.set(sentence.text,prepareText(sentence.text));
        const prepared=texts.get(sentence.text);
        const entry={doc,path,sentence,prepared,offset:signalTieBreak-(path.length-1)*0.5-(sentence.origin==="title"?1:0)};
        for (const key of searchKeys(prepared)) {
          if (!index.has(key)) index.set(key,[]);
          index.get(key).push(entry);
        }
      }
    }
    return {hasPaths:paths.size>0,index};
  }

  function findDocument(c,id) {
    const doc=c.documents.find(d=>d.id===id);
    if (!doc) throw new Error("需要选中一篇已收录材料。");
    return doc;
  }

  function compareSources(doc,claim,origin,start,sources) {
    const left={docId:doc.id,title:origin?doc.title:"手动输入",url:origin?doc.url:null,
      origin:origin || "input",text:claim.text,spans:claim.spans,start};
    const none={status:"no_evidence",label:"没有可核对原句",reason:"未找到已收录的被引出处。",left,right:null,path:[]};
    if (!claim.text) return {...none,reason:"请先输入或选择一句要核对的主张。"};
    if (!sources.hasPaths) return none;
    const relevant=new Set();
    for (const key of searchKeys(claim)) for (const entry of sources.index.get(key) || []) relevant.add(entry);
    const candidates=[];
    for (const entry of relevant) {
      const match=alignSentence(claim,entry.prepared);
      if (match) candidates.push({entry,match,rank:match.rank+entry.offset});
    }
    candidates.sort((a,b)=>b.rank-a.rank);
    if (!candidates.length) return {...none,reason:"已收录出处中未找到对应句。"};
    const best=candidates[0],m=best.match,{doc:source,sentence,path}=best.entry;
    const competing=candidates.slice(1).find(next=>{
      const other=next.match;
      if (Math.abs(best.rank-next.rank)<1 && (other.status!==m.status || (m.reading && other.reading!==m.reading))) return true;
      return source.id!==next.entry.doc.id && m.scopeKey && m.scopeKey===other.scopeKey && m.reading!==other.reading &&
        ["changed","supported"].includes(m.status) && ["changed","supported"].includes(other.status) &&
        other.lexical>=Math.max(0.35,m.lexical-0.20);
    });
    return {status:competing?"uncertain":m.status,label:competing?"多个出处读数不一致":m.label,
      reason:competing?"引用路径中有多条候选证据。":m.reason,
      ...(m.calculation && !competing?{calculation:m.calculation}:{}),
      ...(competing?{alternatives:[{docId:competing.entry.doc.id,title:competing.entry.doc.title,url:competing.entry.doc.url,
        origin:competing.entry.sentence.origin,text:competing.entry.sentence.text,start:competing.entry.sentence.start,
        spans:competing.match.rightSpans,path:competing.entry.path}]}:{}),
      left,right:{docId:source.id,title:source.title,url:source.url,origin:sentence.origin,
        text:sentence.text,spans:m.rightSpans,start:sentence.start},path};
  }

  function align(c,fromDocId,sentenceText) {
    const doc=findDocument(c,fromDocId),text=String(sentenceText || "").trim();
    const origin=text && sourceFields(doc).find(field=>doc[field].includes(text));
    return compareSources(doc,prepareText(text),origin,origin?doc[origin].indexOf(text):null,prepareSources(c,doc));
  }

  function detectable(claim) {
    const text=claim.text.replace(/https?:\/\/[^\s<>]+/gi," ").trim();
    if (!text || /[?？][”’」』]*$/.test(text) || /^(?:请看|请参见|详情参见|了解更多|点击(?:这里|查看)|see also\b)/i.test(text)) return false;
    if (claim.measures.length) return true;
    return claim.words.size>=2 && /全部|均为|显著(?:高于|低于)|高于|低于|快于|慢于|提高|提升|下降|未能|无法|未达到|比.{1,24}(?:更|快|慢|高|低)|(?:higher|lower|faster|slower) than|increased|decreased|failed to/i.test(text);
  }

  function audit(c,docId) {
    const doc=findDocument(c,docId),claims=[];
    for (const sentence of documentSentences(doc)) {
      const prepared=prepareText(sentence.text);
      if (detectable(prepared)) claims.push({sentence,prepared});
    }
    if (!claims.length) return [];
    const sources=prepareSources(c,doc);
    const rows=claims.map(({sentence,prepared})=>({
      sentence:sentence.text,origin:sentence.origin,start:sentence.start,end:sentence.end,
      result:compareSources(doc,prepared,sentence.origin,sentence.start,sources)
    }));
    const priority={changed:0,uncertain:1,no_evidence:2,supported:3};
    return rows.sort((a,b)=>priority[a.result.status]-priority[b.result.status]);
  }

  function passage(text) {
    const prepared=prepareText(text);
    return {text:prepared.text,spans:prepared.spans};
  }

  globalThis.ClaimAlignment=Object.freeze({sentences,align,audit,passage});
})();
