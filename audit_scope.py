import json
from pathlib import Path

from claim_ranker import claim_vector
from learned import load_model, sigmoid
from review_gate import incompatible, review_prediction
from train_ranker import evaluate, prepare


DATA = Path(__file__).resolve().parent / "data"


def run():
    cases = json.loads((DATA / "ranker_scope_holdout.json").read_text())["cases"]
    model = load_model()
    challenger = json.loads((DATA / "ranker_claim_model.json").read_text())
    text_cutoff = json.loads((DATA / "ranker_report_v2.json").read_text())["baseline_threshold"]
    docs = {(case["id"], doc["id"]): doc for case in cases for doc in case["documents"]}
    rows = prepare(cases)["test"]
    current, alternative = [], []
    for case, a, b, _, _ in rows:
        left, right = docs[case, a], docs[case, b]
        p = review_prediction(model, left, right)
        current.append(p["score"] if p["decision"] == "candidate" else -1)
        x = claim_vector(left, right)
        alternative.append(-1 if x[14] or any(x[-3:]) or incompatible(left, right) else
                           sigmoid(challenger["bias"] + sum(w * v for w, v in zip(challenger["weights"], x))))
    return {
        "current": evaluate(rows, current, model.artifact["threshold"]),
        "challenger": evaluate(rows, alternative, challenger["threshold"]),
        "lexical": evaluate(rows, [row[-1][0] for row in rows], text_cutoff),
    }


if __name__ == "__main__":
    print(json.dumps(run(), ensure_ascii=False, indent=2))
