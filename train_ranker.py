import argparse
import hashlib
import itertools
import json
from collections import Counter
from pathlib import Path
from learned import FEATURES,HERE,Ranker,clean,sigmoid,vector

def prepare(cases):
    out={s:[] for s in ("train","calibration","test")}; seen={}; ids=set()
    for c in cases:
        k=c["id"]; sp=c["split"]; docs=c["documents"]; labels={}
        if k in ids or sp not in out: raise ValueError(f"duplicate case or invalid split: {k}")
        ids.add(k); docids={d["id"] for d in docs}
        for i,cluster in enumerate(c["clusters"]):
            for d in cluster:
                if d in labels: raise ValueError(f"duplicate cluster member: {k}/{d}")
                labels[d]=i
        unresolved=set(c.get("unresolved",[]))
        if docids!=set(labels)|unresolved or unresolved&set(labels) or len(docids)!=len(docs): raise ValueError(f"document annotation mismatch: {k}")
        for d in docs:
            for fingerprint in [clean(d.get("url")).strip() if not d.get("url") else d["url"].strip().rstrip("/"),clean(d.get("title")).strip()+" "+clean(d.get("summary")).strip()]:
                if not fingerprint.strip(): continue
                if fingerprint in seen and seen[fingerprint]!=sp: raise ValueError(f"same document crosses splits: {k}/{d['id']}")
                seen[fingerprint]=sp
        for a,b in itertools.combinations(docs,2):
            i,j=a["id"],b["id"]
            if i in unresolved or j in unresolved: continue
            out[sp].append((k,i,j,int(labels[i]==labels[j]),vector(a,b)))
    return out
def fit(rows):
    counts=Counter((k,y) for k,_,_,y,_ in rows); nc=Counter(y for k,y in counts)
    if len(nc)!=2: raise ValueError("training requires both classes")
    w=[0.]*len(FEATURES); bias=0.
    for _ in range(750):
        grad=[.009*x for x in w]; db=0.
        for k,_,_,y,x in rows:
            err=(sigmoid(bias+sum(a*b for a,b in zip(w,x)))-y)/ (2*nc[y]*counts[k,y]); db+=err
            for j,val in enumerate(x): grad[j]+=err*val
        w=[a-.55*b for a,b in zip(w,grad)]; bias-=.55*db
    return {"features":list(FEATURES),"weights":w,"bias":bias,"threshold":1.000001,"algorithm":"case/class-balanced L2 logistic; uncalibrated ranking score"}
def evaluate(rows,scores,t):
    tp=fp=tn=fn=0; errors=[]; case={}
    for (k,a,b,y,_),s in zip(rows,scores):
        p=s>=t; tp+=int(p and y); fp+=int(p and not y); tn+=int(not p and not y); fn+=int(not p and y)
        counts=case.setdefault(k,{"positive":0,"negative":0}); counts["positive" if y else "negative"]+=1
        if p!=bool(y): errors.append({"case":k,"a":a,"b":b,"label":y,"error":"FP" if p else "FN","score":s})
    return dict(tp=tp,fp=fp,tn=tn,fn=fn,precision=tp/(tp+fp) if tp+fp else None,recall=tp/(tp+fn) if tp+fn else None,f1=2*tp/max(1,2*tp+fp+fn),coverage=(tp+fp)/max(1,len(rows)),errors=errors,case_labels=case)
def threshold(rows,scores):
    choices=[]
    if len({r[3] for r in rows})!=2: return 1.000001
    for t in sorted({s for s in scores if s>=0}):
        v=evaluate(rows,scores,t)
        if (v["precision"] or 0)>=.9 and v["tp"]: choices.append((v["tp"],-v["fp"],t))
    return max(choices)[2] if choices else 1.000001
def run(src,model_path,report_path):
    raw=src.read_bytes(); cases=json.loads(raw)["cases"]; rows=prepare(cases)
    artifact=fit(rows["train"]); model=Ranker(artifact)
    rank=lambda r:[(-1.0 if x[-1][14] else model.score(x[-1])) for x in r]
    base=lambda r:[x[-1][0] for x in r]
    cal=rows["calibration"]; artifact["threshold"]=threshold(cal,rank(cal)); bt=threshold(cal,base(cal))
    artifact["corpus_sha256"]=hashlib.sha256(raw).hexdigest()
    report={"corpus_sha256":artifact["corpus_sha256"],"threshold":artifact["threshold"],"baseline_threshold":bt,"calibration_policy":"precision >= .90, then maximum true positives, then fewer false positives; otherwise abstain","splits":{}}
    for split,r in rows.items(): report["splits"][split]={"ranker":evaluate(r,rank(r),artifact["threshold"]),"lexical":evaluate(r,base(r),bt)}
    report["limits"]="Small curated within-case pairs are not independent; candidate means human review, never a proven source relationship. No generalization or advantage established."
    for path,data in [(model_path,artifact),(report_path,report)]: path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n")
    return report
if __name__=="__main__":
    p=argparse.ArgumentParser(); p.add_argument("--corpus",type=Path,default=HERE/"data/ranker_corpus_v2.json"); p.add_argument("--model",type=Path,default=HERE/"data/ranker_model_v2.json"); p.add_argument("--report",type=Path,default=HERE/"data/ranker_report_v2.json"); a=p.parse_args()
    result=run(a.corpus,a.model,a.report); print(json.dumps({k:{m:{j:x[j] for j in ("tp","fp","tn","fn")} for m,x in v.items()} for k,v in result["splits"].items()}))
