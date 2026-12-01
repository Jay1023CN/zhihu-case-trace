import json

from engine import component_pairs, load, metrics
from intake import analyze


report = analyze(load("challenge.json"))
gold = component_pairs([["input-1", "input-2", "input-3"], ["input-4"]])
universe = component_pairs([["input-1", "input-2", "input-3", "input-4"]])
pred = component_pairs([group["documents"] for group in report["groups"]])
print(json.dumps({"metrics": metrics(gold, pred, universe), "unresolved": report["unresolved"]},
                 ensure_ascii=False, indent=2))
