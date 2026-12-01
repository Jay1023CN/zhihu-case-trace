import json
from pathlib import Path

from learned import load_model
from review_gate import review_prediction
from train_ranker import evaluate, prepare


DATA = Path(__file__).resolve().parent / "data"
model = load_model()
v2 = json.loads((DATA / "ranker_report_v2.json").read_text())


def compare_cases(cases):
    rows = prepare(cases)["test"]
    docs = {(case["id"], d["id"]): d for case in cases for d in case["documents"]}
    plain, guarded = [], []
    for k, a, b, _, _ in rows:
        left, right = docs[k, a], docs[k, b]
        raw = model.predict_details(left, right)
        checked = review_prediction(model, left, right)
        plain.append(raw["score"] if raw["decision"] == "candidate" else -1.0)
        guarded.append(checked["score"] if checked["decision"] == "candidate" else -1.0)
    return {"pairs":len(rows),
            "lexical": evaluate(rows, [row[-1][0] for row in rows], v2["baseline_threshold"]),
            "plain": evaluate(rows, plain, model.artifact["threshold"]),
            "guarded": evaluate(rows, guarded, model.artifact["threshold"])}


def run():
    v2_cases = json.loads((DATA / "ranker_corpus_v2.json").read_text())["cases"]
    audit = json.loads((DATA / "ranker_audit.json").read_text())["cases"]
    report = {
        "fresh": compare_cases(audit),
        "regression": compare_cases(v2_cases),
        "limits": "Regression uses the same V2 holdout that motivated the guard; fresh uses two distinct topics and is small.",
    }
    (DATA / "ranker_audit_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    for name in ("fresh", "regression"):
        print(name, {m: (v["tp"], v["fp"], v["fn"]) for m,v in report[name].items() if isinstance(v,dict)})


if __name__ == "__main__":
    run()
