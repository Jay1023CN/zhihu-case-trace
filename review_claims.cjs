"use strict";
const {createHash}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
const repo=__dirname;
const sources={
  noaa:{title:"NOAA 海深问答",url:"https://oceanservice.noaa.gov/facts/oceandepth.html",
    summary:"大洋平均水深约为3682米。页面列出挑战者深渊最大深度测量的研究论文。",refs:["greenaway"]},
  greenaway:{title:"Greenaway 等：潜器剖面",url:"https://doi.org/10.1016/j.dsr.2021.103644",
    corroboration:"https://repository.library.noaa.gov/view/noaa/33477/noaa_33477_DS1.pdf#page=9",
    summary:"潜器剖面测量估计挑战者深渊最大深度约为10935米。"},
  loranger:{title:"Loranger 等：声波回波测深",url:"https://tos.org/oceanography/article/implosion-in-the-challenger-deep-echo-sounding-with-the-shock-wave",
    summary:"声波回波测量估计挑战者深渊最大深度约为10983米。"},
  jpl:{title:"NASA JPL：机智号首次飞行",url:"https://www.jpl.nasa.gov/news/nasas-ingenuity-mars-helicopter-succeeds-in-historic-first-flight/",
    summary:"机智号首次飞行的最大高度为3米。机智号首次飞行的平稳悬停持续30秒。机智号首次飞行的全程持续39.1秒。"},
  nict:{title:"NICT：标准包层直径19芯光纤演示",url:"https://www.nict.go.jp/en/press/2025/05/29-1.html",
    summary:"标准包层19芯光纤的传输距离为1808公里。在这一距离上，标准包层19芯光纤传输速率为1.02 Pb/s。"},
  apple:{title:"Apple：iPhone 15 技术规格",url:"https://support.apple.com/en-us/111831",
    summary:"iPhone 15 搭配20瓦或更高功率的适配器及 USB-C 线，约30分钟最多可充至50%。"},
  qwen:{title:"IT之家：Qwen3 235B 四节点对照",url:"https://www.ithome.com/0/907/113.htm",
    summary:"Qwen3 235B 的四节点测试中，llama.cpp 四节点速度为15.2 tokens/s，Exo 四节点速度为31.9 tokens/s。"}
};
const cases=[
 ["海深换单位","大洋平均水深约为3.682公里。",["noaa"],["noaa","greenaway"],"supported","3.682公里等于3682米。"],
 ["两跳到论文","挑战者深渊最大深度约为10.935公里。",["noaa"],["noaa","greenaway"],"supported","评审笔记指向NOAA，NOAA原页链接研究论文DOI，选定的NOAA摘要没有引入论文数字。",2],
 ["水温无引文","挑战者深渊底层水温约为1.8摄氏度。",["noaa"],["noaa","greenaway"],"no_evidence","所给摘要只提供深度，无法证明水温；不判断世界上的实际水温。"],
 ["混用悬停与全程","机智号首次飞行的平稳悬停持续39.1秒。",["jpl"],["jpl"],"changed","39.1秒是总飞行时间，JPL列出的悬停是30秒。"],
 ["飞行高度换单位","机智号首次飞行的最大高度为300厘米。",["jpl"],["jpl"],"supported","300厘米等于3米。"],
 ["公里误写成米","标准包层19芯光纤的传输距离为1808米。",["nict"],["nict"],"changed","官方值是1808公里。"],
 ["光纤速率变值","标准包层19芯光纤传输速率为1.2 Pb/s。",["nict"],["nict"],"changed","同一光纤同一传输速率，报告为1.02 Pb/s。"],
 ["充电条件被换","iPhone 15 搭配5瓦适配器及 USB-C 线，约30分钟最多可充至50%。",["apple"],["apple"],"uncertain","规格对应20瓦以上适配器，不能推出5瓦适配器的结果。"],
 ["充电约数变硬保证","iPhone 15 搭配20瓦适配器及 USB-C 线，恰好30分钟最多可充至50%。",["apple"],["apple"],"changed","去掉时间的近似限定，变成精确断言。"],
 ["真实增幅复算","从 llama.cpp 四节点 15.2 tokens/s 到 Exo 四节点 31.9 tokens/s，速度提升109.9%。",["qwen"],["qwen"],"supported","(31.9/15.2−1)×100%=109.8684…%，一位小数为109.9%。"],
 ["增幅误算","从 llama.cpp 四节点 15.2 tokens/s 到 Exo 四节点 31.9 tokens/s，速度提升110.9%。",["qwen"],["qwen"],"changed","相同输入，用同一公式得109.9%。"],
 ["同题同数但未引用","标准包层19芯光纤的传输距离为1808公里。",[],["nict"],"no_evidence","笔记没有任何出处；库内恰好有同题同数，不构成传播证据。"],
 ["两篇真实论文读数分歧","挑战者深渊最大深度约为10935米。",["greenaway","loranger"],["greenaway","loranger"],"uncertain","两文采用不同方法，分别得到10935与10983米；不写研究方法时不能当作两文共同结论。"]
];
const baselineDefinition="给定相同范围的资料，在所有摘要中取字符二元组 Dice 最高的句子，不检查引用。Dice<0.18或无候选→no_evidence；主张中所有数字字面值均在该句→supported；双方有数字但不全同→changed；其余→uncertain。无单位换算、限定词、条件或公式处理。";
const frozen="7121863841694a2f3fd0652e56196c275673c0f17e68f91a82da00f56f16c40b";
const dataHash=createHash("sha256").update(JSON.stringify({sources,cases,baselineDefinition,frozen})).digest("hex");
if(process.argv.includes("--seal")){console.log(JSON.stringify({dataHash,frozen,count:cases.length,expected:cases.map(c=>[c[0],c[4]])},null,2));process.exit(0);}
const current=path.join(repo,"claim_alignment.js");
require(path.join(repo,"local_index.js"));
require(current);
console.log("当前内核",createHash("sha256").update(fs.readFileSync(current)).digest("hex"));
function grams(text){const s=text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu,"");return new Set(Array.from({length:Math.max(0,s.length-1)},(_,i)=>s.slice(i,i+2)));}
function baseline(q,keys){
 const g=grams(q),numbers=t=>t.match(/\d+(?:\.\d+)?/g)||[];let best=null;
 for(const k of keys)for(const s of sources[k].summary.split(/[。！？]/).filter(Boolean)){
   const t=grams(s);const score=2*[...g].filter(x=>t.has(x)).length/(g.size+t.size||1);
   if(!best||score>best.score) best={s,score};
 }
 if(!best||best.score<.18) return "no_evidence";
 const a=numbers(q),b=numbers(best.s);
 if(a.length&&a.every(x=>b.includes(x)))return "supported";
 return a.length&&b.length?"changed":"uncertain";
}
let hit=0,baseHit=0;
console.log("数据封印",dataHash,"样本",cases.length);
for(const [name,q,refs,keys,expect,why,hops] of cases){
 const srcs=keys.map(k=>({id:k,...sources[k],kind:"unknown",refs:(sources[k].refs||[]).filter(v=>keys.includes(v)).map(v=>({url:sources[v].url,evidence:"NOAA原网页的研究论文链接"}))}));
 const c={documents:[{id:"judge",title:"评审受控笔记，非媒体原话",url:"https://example.invalid/judge",summary:q,refs:refs.map(v=>({url:sources[v].url,evidence:"评审给出的来源链接"}))},...srcs]};
 const r=ClaimAlignment.align(c,"judge",q),b=baseline(q,keys);hit+=r.status===expect;baseHit+=b===expect;
 console.log([name,expect,r.status,b,r.label,r.path.map(p=>p.to).join(">"),r.right?.text||"—"].join("\t"));
 if(hops)console.log("独立检查路径跳数",hops,"实际",r.path.length);
}
console.log("四状态完全吻合",hit,"/",cases.length,"词面数字基线",baseHit,"/",cases.length);
