(() => {
  "use strict";

  const zhihuHosts = new Set(["zhihu.com", "www.zhihu.com", "zhuanlan.zhihu.com"]);
  const tracking = new Set(["fbclid", "gclid", "spm"]);
  const stop = new Set(("为什么 为何 怎么 如何 什么 多少 有没有 是否 是不是 请问 请帮 我想 想知道 关于 有关 相关 哪个 哪些 哪种 哪儿 哪里 能否 查找 搜索 来源 材料 文章 资料 介绍 结果 进行 使用 说明 使用说明 帮忙 告诉 知道 需要 多久 这个 这次 一个 可以 以及 因为 我们 他 它 的 是 为 有 会 了 和 与 及 在 用 吗 呢 把 从 " +
    "a an the is are was were of for to and or in on at with why how what which who does do did about can would could find show me").split(/\s+/));
  const segmenter = new Intl.Segmenter("zh", {granularity: "word"});

  function webURL(raw) {
    if (typeof raw !== "string" || /[\s\\]/.test(raw)) return null;
    try {
      const url = new URL(raw);
      return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url : null;
    } catch {
      return null;
    }
  }

  function urlKey(raw) {
    const url = webURL(raw);
    if (!url) return "";
    const path = url.pathname.replace(/\/+$/, "") || "/";
    if (zhihuHosts.has(url.hostname)) {
      const article = path.match(/\/(?:art|p)\/(\d+)$/);
      const answer = path.match(/\/(?:ans|answer)\/(\d+)$/);
      if (article) return "https://zhihu.com/p/" + article[1];
      if (answer) return "https://zhihu.com/answer/" + answer[1];
    }
    const params = new URLSearchParams();
    for (const [name, value] of url.searchParams) {
      if (!name.toLowerCase().startsWith("utm_") && !tracking.has(name.toLowerCase())) params.append(name, value);
    }
    params.sort();
    return url.origin + path + (params.size ? "?" + params.toString() : "");
  }

  function articleTexts(doc) {
    return [...new Set([doc.summary, doc.text, doc.content, doc.body].filter(value => typeof value === "string" && value.trim()))];
  }

  const manualLabel = "用户补充出处";
  const manualEvidence = "用户将此材料列为出处，引用关系未经系统核对。";

  function refsOf(doc) {
    const refs = new Map();
    for (const entry of doc.refs || []) {
      const ref = typeof entry === "string" ? {url: entry} : entry;
      const key = ref && urlKey(ref.url);
      if (key && (!refs.has(key) || refs.get(key).manual)) refs.set(key, {
        url: ref.url, evidence: ref.evidence || (ref.manual === true ? manualEvidence : "材料的来源记录列出了这个网址。"),
        ...(ref.manual === true ? {manual: true, ...(ref.excerpt ? {excerpt: ref.excerpt} : {})} : {}),
        ...(webURL(ref.sourceUrl) ? {sourceUrl: ref.sourceUrl} : {})
      });
    }
    const text = articleTexts(doc).join("\n");
    for (const match of text.matchAll(/https?:\/\/[^\s<>"'`，。；、！？）】》「」『』]+/gi)) {
      let raw = match[0].replace(/[.,;:!?\]]+$/, "");
      while (raw.endsWith(")") && raw.split(")").length > raw.split("(").length) raw = raw.slice(0, -1);
      const key = urlKey(raw);
      if (key && !refs.has(key)) refs.set(key, {url: raw, evidence: "提供的摘录中出现了这个来源网址。"});
    }
    refs.delete(urlKey(doc.url));
    return refs;
  }

  function normalized(text) {
    return String(text || "").normalize("NFKC").toLowerCase().replace(/https?:\/\/\S+/g, " ");
  }

  function terms(text) {
    const result = [];
    const chunks = normalized(text).match(/[\p{Script=Han}]+|[a-z\d]+(?:[.][a-z\d]+)*/gu) || [];
    for (const chunk of chunks) {
      if (!/\p{Script=Han}/u.test(chunk)) {
        if (!stop.has(chunk) && (chunk.length > 1 || /^\d$/.test(chunk))) result.push(chunk);
        const parts = chunk.match(/[a-z]+|\d+(?:\.\d+)?/g) || [];
        if (parts.length > 1) result.push(...parts.filter(part => part.length > 1 && !stop.has(part)));
        continue;
      }
      let run = "";
      const flush = () => {
        for (let i = 0; i + 1 < run.length; i++) result.push("~" + run.slice(i, i + 2));
        run = "";
      };
      for (const {segment} of segmenter.segment(chunk)) {
        if (stop.has(segment)) {
          flush();
        } else {
          if (segment.length >= 2) result.push(segment);
          run += segment;
        }
      }
      flush();
    }
    return result;
  }

  const termCache = new WeakMap();

  function indexedTerms(doc) {
    const fields = [doc.title, doc.topic, articleTexts(doc).join(" "), doc.author, doc.platform];
    const previous = termCache.get(doc);
    if (previous && fields.every((value, i) => value === previous.fields[i])) return previous;
    const counts = new Map();
    let length = 0;
    const weights = [3.5, 2, 1, 1, 0.5];
    fields.forEach((value, i) => {
      for (const term of terms(value)) {
        length++;
        counts.set(term, (counts.get(term) || 0) + weights[i]);
      }
    });
    const indexed = {fields, counts, length};
    termCache.set(doc, indexed);
    return indexed;
  }

  function search(query, docs) {
    const queryTerms = [...new Set(terms(query))];
    if (!queryTerms.length || !Array.isArray(docs) || !docs.length) return [];
    const byURL = new Map();
    for (const doc of docs) {
      const key = doc && urlKey(doc.url);
      if (key && !byURL.has(key)) byURL.set(key, doc);
    }
    const keywords = queryTerms.filter(term => !term.startsWith("~"));
    const queryGrams = queryTerms.length - keywords.length;
    const identifiers = keywords.filter(term => /[a-z]/.test(term) && /\d/.test(term));
    const frequencies = new Map();
    const entries = [];
    for (const [key, doc] of byURL) {
      const index = indexedTerms(doc);
      const counts = new Map();
      for (const term of queryTerms) {
        const count = index.counts.get(term);
        if (!count) continue;
        counts.set(term, count);
        frequencies.set(term, (frequencies.get(term) || 0) + 1);
      }
      entries.push({key, doc, counts, length: index.length});
    }
    const average = entries.reduce((n, entry) => n + entry.length, 0) / (entries.length || 1);
    const scores = [];
    for (const entry of entries) {
      let score = 0, words = 0, grams = 0;
      for (const [term, tf] of entry.counts) {
        const df = frequencies.get(term);
        const idf = Math.log(1 + (entries.length - df + 0.5) / (df + 0.5));
        const weight = term.startsWith("~") ? 0.4 : 1;
        score += weight * idf * tf * 2.2 / (tf + 1.2 * (0.3 + 0.7 * entry.length / (average || 1)));
        if (term.startsWith("~")) grams++; else words++;
      }
      const enoughWords = words > 0 && words >= Math.max(Math.min(2, keywords.length), Math.ceil(keywords.length * 0.5));
      const enoughGrams = grams >= 2 && grams >= Math.ceil(queryGrams * 0.65);
      if (!enoughWords && !enoughGrams) continue;
      const compact = normalized([entry.doc.title, entry.doc.topic, ...articleTexts(entry.doc)].join(" ")).replace(/[\s-]+/g, "");
      if (identifiers.some(id => !entry.counts.has(id) && !compact.includes(id))) continue;
      scores.push({score, ...entry});
    }
    scores.sort((a, b) => b.score - a.score);
    if (!scores.length) return [];
    const matches = scores.filter(item => item.score >= scores[0].score * 0.22).slice(0, 20);
    const seeds = matches.slice(0, 12);
    const result = expandReferences(seeds.map(seed => seed.key), byURL);
    for (const match of matches) {
      if (result.size === 20) break;
      result.set(match.key, match.doc);
    }
    const direct = matches.filter(match => result.has(match.key)).map(match => match.doc);
    const directKeys = new Set(direct.map(doc => urlKey(doc.url)));
    return direct.concat([...result].filter(([key]) => !directKeys.has(key)).map(([, doc]) => doc));
  }

  function expandReferences(seedKeys, byURL, followSources = false) {
    const result = new Map(seedKeys.map(key => [key, byURL.get(key)]));
    const outgoing = new Map(), incoming = new Map();
    for (const [key, doc] of byURL) {
      const targets = [...refsOf(doc).keys()].filter(target => byURL.has(target));
      outgoing.set(key, targets);
      for (const target of targets) {
        if (!incoming.has(target)) incoming.set(target, []);
        incoming.get(target).push(key);
      }
    }
    if (followSources) {
      for (const seed of result.keys()) {
        for (const key of outgoing.get(seed)) {
          if (result.size === 20) return result;
          result.set(key, byURL.get(key));
        }
      }
    }
    for (const seed of seedKeys) {
      for (const key of [...outgoing.get(seed), ...(incoming.get(seed) || [])]) {
        if (result.size === 20) break;
        result.set(key, byURL.get(key));
      }
    }
    return result;
  }

  function related(url, docs) {
    const key = urlKey(url), byURL = new Map(docs.map(doc => [urlKey(doc.url), doc]));
    return byURL.has(key) ? [...expandReferences([key], byURL, true).values()] : [];
  }

  function normalizeDocuments(rows) {
    if (!Array.isArray(rows)) throw new Error("材料必须为列表。");
    const docs = new Map();
    for (const row of rows) {
      const summary = row && articleTexts(row)[0];
      if (!summary || typeof row.title !== "string" || !row.title.trim()) throw new Error("每条材料都需要标题和摘录。");
      if (row.refs != null && !Array.isArray(row.refs)) throw new Error("材料的来源记录必须为列表。");
      const key = urlKey(row.url);
      if (!key) throw new Error("材料需要有效的 HTTP 或 HTTPS 原文链接。");
      const kind = row.kind || "unknown";
      if (!["unknown", "original", "report", "repost", "mirror"].includes(kind)) throw new Error("材料类型不受支持。");
      let doc = docs.get(key);
      if (!doc) {
        doc = {...row, id: "local-" + (docs.size + 1), title: row.title.trim(), summary: summary.trim(),
               platform: row.platform || webURL(row.url).hostname, kind: kind === "repost" ? "mirror" : kind,
               facts: row.facts || {}, refs: []};
        docs.set(key, doc);
      } else {
        if (!doc.summary.split("\n").includes(summary.trim())) doc.summary += "\n" + summary.trim();
        if (kind !== "unknown" && doc.kind !== (kind === "repost" ? "mirror" : kind)) doc.kind = "unknown";
      }
      const refs = new Map(doc.refs.map(ref => [urlKey(ref.url), ref]));
      for (const [target, ref] of refsOf(row)) {
        if (!refs.has(target) || refs.get(target).manual && !ref.manual) refs.set(target, ref);
      }
      doc.refs = [...refs.values()];
    }
    return [...docs.values()];
  }

  function publicationIdentity(doc) {
    const title=doc.title.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
    const text=Array.from(doc.summary.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu,""));
    return {title,grams:new Set(text.slice(1).map((ch,index)=>text[index]+ch))};
  }

  function collectPublications(documents,edges) {
    const signatures=documents.map(publicationIdentity);
    for(let i=0;i<documents.length;i++){
      const a=documents[i],left=signatures[i];
      if(left.title.length<5 || !left.grams.size)continue;
      for(let j=i+1;j<documents.length;j++){
        const b=documents[j],right=signatures[j];
        if(left.title!==right.title || !right.grams.size)continue;
        const intersect=[...left.grams].filter(value=>right.grams.has(value)).length;
        if(intersect/(left.grams.size+right.grams.size-intersect)<0.68)continue;
        edges.push({from:a.id,to:b.id,relation:"duplicate",symmetric:true,
          label:"同一评测的发布版本",reasons:["标题一致，正文摘录高度重合"]});
      }
    }
    return publicationComponents(documents,edges);
  }

  function publicationComponents(documents,edges) {
    const parents=new Map(documents.map(doc=>[doc.id,doc.id]));
    function root(id) {
      const parent=parents.get(id);
      return parent===id?id:root(parent);
    }
    for(const edge of edges)if(edge.relation==="duplicate" && parents.has(edge.from) && parents.has(edge.to)) {
      parents.set(root(edge.to),root(edge.from));
    }
    const groups=new Map();
    for(const doc of documents){
      const key=root(doc.id);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(doc.id);
    }
    return [...groups.values()].filter(group=>group.length>1);
  }

  function analyze(title, rows) {
    const documents = normalizeDocuments(rows);
    const byURL = new Map(documents.map(doc => [urlKey(doc.url), doc]));
    const recorded = new Map(documents.map(doc => [doc.id, doc.refs.filter(ref => !ref.manual)]));
    const outgoing = new Map(documents.map(doc => [doc.id, recorded.get(doc.id).map(ref => byURL.get(urlKey(ref.url))).filter(Boolean)]));
    function reaches(start, end, seen = new Set()) {
      if (start === end) return true;
      if (seen.has(start)) return false;
      seen.add(start);
      return outgoing.get(start).some(doc => reaches(doc.id, end, seen));
    }
    function rootFor(doc) {
      if (doc.kind === "original") return doc.id;
      const targets = outgoing.get(doc.id);
      if (!["report", "mirror"].includes(doc.kind) || recorded.get(doc.id).length !== 1 || targets.length !== 1) return null;
      const target = targets[0];
      return reaches(target.id, doc.id) ? null : rootFor(target);
    }
    const roots = new Map(documents.map(doc => [doc.id, rootFor(doc)]));
    const groups = documents.filter(doc => doc.kind === "original").map(doc => ({
      id: doc.id, documents: [doc.id, ...documents.filter(item => item.id !== doc.id && roots.get(item.id) === doc.id).map(item => item.id)]
    }));
    const edges = [];
    for (const doc of documents) {
      for (const ref of doc.refs) {
        const target = byURL.get(urlKey(ref.url));
        if (!target) continue;
        const inherited = !ref.manual && doc.kind !== "original" && roots.get(doc.id) && roots.get(doc.id) === roots.get(target.id);
        const relation = inherited ? (doc.kind === "mirror" ? "duplicate" : "derived") : "reference";
        const label = ref.manual ? manualLabel : {duplicate: "标注转载 · 出处明确", derived: "转述 · 出处明确", reference: "材料中提及的出处"}[relation];
        const reasons = [ref.evidence];
        if (reaches(target.id, doc.id)) reasons.push("这些材料构成相互引用，独立来源仍需核对。");
        edges.push({from: doc.id, to: target.id, relation, label, reasons,
                    ...(ref.manual ? {manual: true, ...(ref.excerpt ? {excerpt: ref.excerpt} : {})} : {}),
                    ...(ref.sourceUrl ? {sourceUrl: ref.sourceUrl} : {})});
      }
    }
    const publicationGroups=collectPublications(documents,edges);
    // Keep the publication graph visible, but a multi-source report cannot establish
    // a unique experimental origin or join two experiments through a duplicate chain.
    const ambiguous=new Set(documents.filter(doc=>["report","mirror"].includes(doc.kind)
      && recorded.get(doc.id).length>1).map(doc=>doc.id));
    if(ambiguous.size){
      const dependents=new Map();
      for(const doc of documents){
        if(!["report","mirror"].includes(doc.kind) || recorded.get(doc.id).length!==1
          || outgoing.get(doc.id).length!==1)continue;
        const target=outgoing.get(doc.id)[0].id;
        if(!dependents.has(target))dependents.set(target,[]);
        dependents.get(target).push(doc.id);
      }
      // Explicit single-source chains inherit the unresolved origin; manual notes,
      // unrelated fingerprints and original/unknown documents do not propagate it.
      const queue=[...ambiguous];
      for(let i=0;i<queue.length;i++)for(const id of dependents.get(queue[i])||[]){
        if(!ambiguous.has(id)){ambiguous.add(id);queue.push(id);}
      }
    }
    const experimentalPublications=ambiguous.size
      ? publicationComponents(documents.filter(doc=>!ambiguous.has(doc.id)),edges)
      : publicationGroups;
    for(const versions of experimentalPublications){
      const originals=groups.filter(group=>versions.includes(group.id));
      if(!originals.length)continue;
      const [retained,...merged]=originals;
      retained.documents=[...new Set([...originals.flatMap(group=>group.documents),...versions])];
      if(merged.length)retained.rootId=null;
      for(const id of retained.documents)roots.set(id,retained.id);
      for(const group of merged)groups.splice(groups.indexOf(group),1);
    }
    const unresolved = documents.filter(doc => !roots.get(doc.id)).map(doc => doc.id);
    const heading = String(title || "").trim() || "本地材料";
    return {id: "local-" + stableHash([heading, ...byURL.keys()].join("\n")), title: heading, sourceProvider: "本地资料库",
            description: "根据本地材料中的明确网址和来源标注整理。",
            caseNote: "相同原文网址只计一次。明确标作一手的材料单独成组；有唯一可追溯出处的转述或转载可以随该组展示。文中提及、互引、多来源和文本近似均保留核查空间。",
            documents, groups, publicationGroups, edges, unresolved, suggestions: [],
            stats: {documents: documents.length, baseline: documents.length, experiments: groups.length, unresolved: unresolved.length}};
  }

  function stableHash(value) {
    let hash = 2166136261;
    for (const ch of value) hash = Math.imul(hash ^ ch.codePointAt(0), 16777619);
    return (hash >>> 0).toString(36);
  }

  function sourceEdge(c, article, key) {
    const target = c.documents.find(doc => urlKey(doc.url) === key);
    return target && c.edges.some(edge => edge.from === article.id && edge.to === target.id);
  }

  function addSource(c, article, source, excerpt) {
    const key = urlKey(source.url);
    let target = c.documents.find(doc => urlKey(doc.url) === key);
    const added = !target;
    if (added) {
      const base = "source-" + stableHash(key);
      let id = base, suffix = 2;
      const ids = new Set(c.documents.map(doc => doc.id));
      while (ids.has(id)) id = base + "-" + suffix++;
      target = {id, title: source.title, summary: source.summary, url: source.url, kind: "unknown",
                platform: webURL(source.url).hostname, facts: {"材料性质": manualLabel}, refs: []};
    }
    const ref = {url: target.url, manual: true, evidence: manualEvidence, ...(excerpt ? {excerpt} : {})};
    const refs = article.refs || [];
    const updated = refs.some(r => r?.manual === true && urlKey(r.url) === key) ? article :
      {...article, refs: [...refs, ref]};
    const documents = c.documents.map(doc => doc.id === article.id ? updated : doc);
    if (added) documents.push(target);
    const edge = {from: article.id, to: target.id, relation: "reference", manual: true,
                  label: manualLabel, reasons: [manualEvidence], ...(excerpt ? {excerpt} : {})};
    const unresolved = added ? [...c.unresolved, target.id] : c.unresolved;
    return {result: {...c, documents, edges: [...c.edges, edge], unresolved,
                     stats: added ? {...c.stats, documents: documents.length, baseline: c.stats.baseline + 1,
                                     unresolved: unresolved.length} : c.stats}, records: [updated, target]};
  }

  function attachSource(currentCase, articleId, parsedSource) {
    const article = currentCase.documents.find(doc => doc.id === articleId);
    if (!article) throw new Error("当前结果里找不到所选文章。");
    const key = urlKey(parsedSource?.url);
    if (!key || !parsedSource.title?.trim() || !parsedSource.summary?.trim()) throw new Error("请补全出处的原文链接、标题和摘录。");
    if (key === urlKey(article.url)) throw new Error("原文章不能作为自己的补充出处。");
    if (sourceEdge(currentCase, article, key)) throw new Error("该文章已经连接到这个出处。");
    return addSource(currentCase, article, parsedSource, parsedSource.summary);
  }

  function restoreSources(currentCase, records) {
    const saved = new Map(Array.from(records, doc => [urlKey(doc.url), doc]));
    const found = new Map(currentCase.documents.map(doc => [urlKey(doc.url), doc]));
    let result = currentCase;
    for (const [articleKey, current] of found) {
      let article = current;
      for (const ref of saved.get(articleKey)?.refs || []) {
        if (ref?.manual !== true) continue;
        const key = urlKey(ref.url);
        const target = found.get(key) || saved.get(key);
        if (!key || key === articleKey || !target || sourceEdge(result, article, key)) continue;
        const addition = addSource(result, article, target, ref.excerpt);
        result = addition.result;
        [article] = addition.records;
        found.set(key, addition.records[1]);
      }
    }
    return result;
  }

  globalThis.LocalTrace = Object.freeze({urlKey, search, related, prepare: normalizeDocuments, analyze, attachSource, restoreSources});
})();
