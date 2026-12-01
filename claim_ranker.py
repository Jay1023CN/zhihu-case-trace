"""Offline challenger. Candidate evidence, never proof of common origin."""
import re
from learned import clean, vector, jac, RATE, FEATURES

VERSION = re.compile(r"(?<![a-z0-9.])(?:v|version\s*|版本\s*|build\s*)(\d+\.\d+(?:\.\d+)*)(?![\d.])")
ENGINES = re.compile(r"(?<![a-z])(?:vllm|llama\.cpp|hibana|ollama|tensorrt(?:-llm)?|mlx)(?![a-z])")
HARDWARE = re.compile(r"(?<![a-z])(?:rtx\s*[0-9]{4}(?:\s*ti)?|jetson(?: agx)? thor|dgx spark|gb10|h100|a100)(?![a-z])")
MEASURE = re.compile(r"(\d+(?:\.\d+)?)\s*(%|°|度|degrees?\b|tok(?:en)?s?\s*/\s*s\b|fps\b|ms\b|毫秒|瓦|watts?\b)")
PERCENT = (("grade",r"grade|坡比|坡度"),("success",r"success|成功率"),("accuracy",r"准确率|正确率|accuracy"),("improvement",r"提升|improvement|speedup"))
FEATURE_NAMES = (*FEATURES,"claim_agreement","coresident_run","engine_conflict","device_conflict","same_number_wrong_metric")
def extract(d):
    s = clean(d.get("title")) + "; " + clean(d.get("summary"))
    src = clean(d.get("summary"))
    measures=set()
    for cl in re.split(r"[;；。!?！]|(?<!\d)\.(?!\d)", src):
        for m in MEASURE.finditer(cl):
            n,u=m.groups()
            if u=="%":
                anchors=[(min(abs(z.end()-m.start()),abs(z.start()-m.end())),kind)
                         for kind,p in PERCENT for z in re.finditer(p,cl)]
                u=min(anchors)[1] if anchors and min(anchors)[0]<=30 else None
            elif u in ("°","度") or u.startswith("degree"): u="angle"
            elif "/" in u: u="throughput"
            elif u in ("ms","毫秒"): u="latency"
            elif u in ("瓦","watt","watts"): u="power"
            if u: measures.add((u,float(n)))
    dev={re.sub(r"\s+","",x).replace("jetsonagxthor","jetsonthor").replace("gb10","dgxspark") for x in HARDWARE.findall(s)}
    return set(VERSION.findall(s)),measures,set(ENGINES.findall(s)),dev
def conflict(a,b): return len(a)==len(b)==1 and a.isdisjoint(b)
def claim_vector(a,b):
    x=vector(a,b)
    v,m,e,h=extract(a); V,M,E,H=extract(b)
    x[10]=jac(v,V)
    x.extend([jac(m,M),float(bool(m&M and (e&E or h&H))),float(conflict(e,E)),float(conflict(h,H)),
              float(any(n==N and k!=K for k,n in m for K,N in M) and not m&M)])
    return x
