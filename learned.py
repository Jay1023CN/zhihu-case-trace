import json
import math
import re
import unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
ALIASES = {
    "release": ("发布", "release", "launch", "推出"), "benchmark": ("基准", "benchmark", "评测"),
    "model": ("模型", "model"), "memory": ("显存", "内存", "memory"), "training": ("训练", "training"),
    "inference": ("推理", "inference"), "quantization": ("量化", "quantization"), "robot": ("机器人", "robot"),
    "open source": ("开源", "open source", "open-source"), "dataset": ("数据集", "dataset"),
    "battery": ("电池", "battery"), "landing": ("着陆", "landing"), "sample": ("样本", "样品", "sample"),
    "launch": ("发射", "lift-off", "liftoff"), "mission": ("任务", "mission"),
}
UNITS = {"%":"%", "percent":"%", "gb":"gb", "gb/s":"gb/s", "tb":"tb", "mb":"mb", "ghz":"ghz",
         "mhz":"mhz", "ms":"ms", "毫秒":"ms", "km":"km", "公里":"km", "千米":"km", "kg":"kg",
         "公斤":"kg", "千克":"kg", "克":"g", "cm":"cm", "厘米":"cm", "mm":"mm", "毫米":"mm",
         "b":"b", "bit":"bit", "bits":"bit", "比特":"bit", "tokens/s":"tokens/s", "fps":"fps",
         "watts":"w", "w":"w", "mmhg":"mmhg", "km/s":"km/s", "nm":"nm", "纳米":"nm"}
NUM = re.compile(r"(?<![\da-z])(\d+(?:\.\d+)?)\s*[-‐]?\s*("+"|".join(map(re.escape,sorted(UNITS,key=len,reverse=True)))+r")(?![a-z])")
FEATURES = ("lexical","title","containment","words","named","named_count","concept","number","typed","typed_disagreement","version","cross","rare_shape","decode_match","decode_conflict","build_match","quant_match")
def clean(s):
    return re.sub(r"https?://[^\s<>]+", " ", unicodedata.normalize("NFKC",str(s or "")).lower())
def grams(s):
    groups=re.findall(r"[a-z0-9]+|[\u3400-\u9fff]+",s)
    return {x for g in groups for x in ([g] if len(g)==1 else [g[i:i+2] for i in range(len(g)-1)])}
def jac(a,b):
    return len(a&b)/max(1,len(a|b))
def fields(d):
    t,s=clean(d.get("title")),clean(d.get("summary"))
    v=t+" "+s
    words=set(re.findall(r"[a-z][a-z0-9.+-]{2,}",v))-set("the and for with from this that about new was are its into how our has was over than model paper report study".split())
    named={w for w in words if re.search(r"\d",w)}
    concepts={k for k,z in ALIASES.items() if any(x in v for x in z)}
    typed={(UNITS[u],float(n)) for n,u in NUM.findall(v)}
    return grams(t),grams(v),words,named,concepts,set(re.findall(r"(?<!\d)\d+(?:\.\d+)?(?!\d)",v)),typed,set(re.findall(r"(?<![\w.])v?(\d+\.\d+(?:\.\d+)*)",v,re.ASCII)),grams(s)
RATE = r"(\d+(?:\.\d+)?)\s*(?:tok(?:en)?s?\s*(?:/\s*s(?:ec(?:ond)?s?)?\b|per second\b)|(?:个)?(?:词元|词|令牌)\s*/\s*秒)"
DECODE = re.compile(r"解码|生成|decode|generation|text generation|eval rate")
OTHER = re.compile(r"prefill|prompt eval|预填充|预处理|预测|estimated|理论|theoretical|peak")
BUILDS = r"(?:llama\.cpp[^\n；;]{0,32}?(?:build\s*[:#]?\s*|\b)(b\d{3,}|[a-f0-9]{7,12}|\d{4,6})(?![\w.]))"
QUANTS = r"\b(?:iq[1-8]_[a-z0-9_]+|q[1-8]_[a-z0-9_]+|fp16|bf16|fp8|int8|int4)\b"
MODEL = r"\b(?:qwen|deepseek|llama|mistral|gemma|nemotron)[a-z0-9.-]*(?:[- ]\d+(?:\.\d+)?b)?"
GPU = r"\b(?:rtx\s*)?(?:[345]0[56789]0(?:\s*ti)?|h100|a100|l40s?)\b"
def decode_records(d):
    s=clean(d.get("title"))+";"+clean(d.get("summary"))
    all_models=set(re.findall(MODEL,s)); all_gpus={re.sub(r"^rtx\s*","",x) for x in re.findall(GPU,s)}
    def unique(xs): return next(iter(xs)) if len(xs)==1 else None
    records=[]
    for clause in re.split(r"[;；。！!?\n]|(?<!\d)\.(?!\d)",s):
        if not DECODE.search(clause) or OTHER.search(clause): continue
        matches=re.findall(RATE,clause)
        if len(matches)!=1 or re.search(r"\d\s*[-–~至]\s*"+RATE,clause): continue
        models=set(re.findall(MODEL,clause)) or all_models
        gpus={re.sub(r"^rtx\s*","",x) for x in re.findall(GPU,clause)} or all_gpus
        records.append((float(matches[0]),unique(models),unique(gpus)))
    return s,records
def context(a,b):
    a,A=decode_records(a); b,B=decode_records(b)
    matches=[abs(x-y)<=max(.10,.005*max(x,y)) for x,m,g in A for y,n,h in B if m==n and g==h and m and g]
    # Require one clear configuration on each side; differing workloads can yield different rates.
    ab,bb=set(re.findall(BUILDS,a)),set(re.findall(BUILDS,b))
    aq,bq=set(re.findall(QUANTS,a)),set(re.findall(QUANTS,b))
    different_config=bool((ab and bb and not ab&bb) or (aq and bq and not aq&bq))
    clash=bool(matches and not any(matches) and not different_config and len(A)==len(B)==1)
    return float(any(matches)),float(clash),jac(ab,bb),jac(aq,bq)
def vector(a,b):
    t,g,w,n,c,d,u,v,s=fields(a); T,G,W,N,C,D,U,V,S=fields(b)
    common={k for k,_ in u}&{k for k,_ in U}
    clashes=sum(1 for k in common if not {val for unit,val in u if unit==k}&{val for unit,val in U if unit==k})
    return [jac(g,G),jac(t,T),len(g&G)/max(1,min(len(g),len(G))),jac(w,W),jac(n,N),min(1,len(n&N)/2),jac(c,C),jac(d,D),jac(u,U),clashes/max(1,len(common)),jac(v,V),max(jac(t,S),jac(T,s)),min(1,len({x for x in w&W if len(x)>=7})/4),*context(a,b)]
def sigmoid(z):
    return 1/(1+math.exp(-max(-50,min(50,z))))
class Ranker:
    def __init__(self,artifact):
        if tuple(artifact["features"]) not in (FEATURES,FEATURES[:13]): raise ValueError("feature schema mismatch")
        self.artifact=artifact
    def score(self,x):
        a=self.artifact
        return sigmoid(a["bias"]+sum(i*j for i,j in zip(a["weights"],x)))
    def predict_details(self,a,b):
        x=vector(a,b); y=self.score(x); t=self.artifact["threshold"]
        signals=[s for i,s in [(4,"共有含编号的英文名称"),(8,"数值与单位一致"),(9,"同单位数值不一致"),(10,"版本号重合"),(13,"同配置解码速度一致"),(14,"同配置解码速度冲突，保留人工复核")] if x[i]>0]
        return {"score":y,"threshold":t,"decision":"candidate" if y>=t and (len(self.artifact["weights"])==13 or not x[14]) else "abstain","signals":signals}
def load_model(path=None):
    return Ranker(json.loads(Path(path or HERE/"data/ranker_model_v2.json").read_text()))
