import csv
import json
from collections import defaultdict
from hashlib import sha256
from pathlib import Path
from unittest.mock import patch

from engine import component_pairs, connected_groups, metrics, solve, url_key
from topic_search import find_topic


ROOT = Path(__file__).resolve().parent
FIXTURE = ROOT / "data/public_source_eval.tsv"


def evaluate():
    topics = defaultdict(list)
    with FIXTURE.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            topics[row["topic"]].append(row)

    reports = []
    for topic, rows in topics.items():
        documents = [{key: row[key] for key in ("title", "summary", "url")} for row in rows]
        with patch("topic_search.search", return_value=documents):
            result = find_topic(topic, cli="replay")["case"]

        ids_by_url = {url_key(doc["url"]): doc["id"] for doc in result["documents"]}
        sources = defaultdict(list)
        examples = []
        for row in rows:
            source = row["source"]
            if source not in sources:
                examples.append({"label": source, "url": row["url"]})
            sources[source].append(ids_by_url[url_key(row["url"])])

        ids = [doc for group in sources.values() for doc in group]
        universe = component_pairs([ids])
        gold = component_pairs(sources.values())
        predicted = component_pairs(group["documents"] for group in result["groups"]) & universe
        evaluated_docs = [doc for doc in result["documents"] if doc["id"] in ids]
        _, base_links = solve({"documents": evaluated_docs}, independent_baseline=True)
        baseline = component_pairs(connected_groups(ids, base_links))
        reports.append({
            "title": topic,
            "documents": len(documents),
            "pairs": len(universe),
            "sameSource": len(gold),
            "unresolved": len(set(ids) & set(result["unresolved"])),
            "engine": metrics(gold, predicted, universe),
            "baseline": metrics(gold, baseline, universe),
            "examples": examples,
        })

    return {
        "date": "2026-12-02",
        "fixtureSha256": sha256(FIXTURE.read_bytes()).hexdigest(),
        "topics": reports,
    }


if __name__ == "__main__":
    print(json.dumps(evaluate(), ensure_ascii=False, indent=2))
