"""Reproduce a challenger without altering production settings or the frozen V2 files."""
import json
from pathlib import Path
import train_ranker as t
import learned as l
from claim_ranker import FEATURE_NAMES,claim_vector
from review_gate import incompatible
P=Path(__file__).resolve().parent/'data'
def run():
    corpus=json.loads((P/'ranker_corpus_v2.json').read_text())['cases']
    external=json.loads((P/'ranker_audit.json').read_text())['cases']
    new=json.loads((P/'ranker_astronomy.json').read_text())['cases']
    docs={(c['id'],d['id']):d for c in corpus+external+new for d in c['documents']}
    def rows(cs,sp):
        return [(k,a,b,y,claim_vector(docs[k,a],docs[k,b])) for k,a,b,y,_ in t.prepare(cs)[sp]]
    train,cal=rows(corpus,'train'),rows(corpus,'calibration')
    orig=t.FEATURES
    try:
        t.FEATURES=FEATURE_NAMES
        model=t.fit(train)
    finally: t.FEATURES=orig
    def scores(rs):
        vals=[]
        for k,a,b,y,x in rs:
            # Conflicting single run setups abstain, not a declaration of unrelated sources.
            bad=(x[14] or x[-1] or x[-2] or x[-3] or incompatible(docs[k,a],docs[k,b]))
            vals.append(-1 if bad else l.sigmoid(model['bias']+sum(i*j for i,j in zip(model['weights'],x))))
        return vals
    cut=t.threshold(cal,scores(cal));model['threshold']=cut
    base=json.loads((P/'ranker_report_v2.json').read_text())['baseline_threshold']
    v2=l.load_model()
    from review_gate import review_prediction
    out={}
    for key,rs in [('calibration',cal),('previous_test',rows(corpus,'test')),('previous_audit',rows(external,'test')),('new_astronomy',rows(new,'test'))]:
        prior=[review_prediction(v2,docs[k,a],docs[k,b]) for k,a,b,_,_ in rs]
        out[key]=dict(challenger=t.evaluate(rs,scores(rs),cut),lexical=t.evaluate(rs,[x[0] for *_,x in rs],base),current=t.evaluate(rs,[z['score'] if z['decision']=='candidate' else -1 for z in prior],v2.artifact['threshold']))
    (P/'ranker_claim_model.json').write_text(json.dumps(model,indent=2)+'\n')
    (P/'ranker_claim_report.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
    print({k:{m:(v['tp'],v['fp'],v['fn']) for m,v in ms.items()} for k,ms in out.items()})
if __name__=='__main__': run()
