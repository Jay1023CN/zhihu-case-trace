import json
from pathlib import Path
from urllib.parse import urlsplit

from engine import url_key


DATA = Path(__file__).resolve().parent / "data"
CORPORA = ("ranker_corpus_v2", "ranker_audit", "ranker_astronomy", "ranker_public_holdout",
           "ranker_training_additions", "ranker_final_blind", "ranker_followup_blind")


def load_library():
    def read(name):
        return json.loads((DATA / (name + ".json")).read_text(encoding="utf-8"))

    cases = read("cases")
    collections = [(case["title"], case["documents"]) for case in cases]
    collections.append(("", read("local_public_sources")))
    challenge = read("challenge")
    collections.append((challenge["title"], challenge["documents"]))
    for name in CORPORA:
        collections.extend(("", case["documents"]) for case in read(name)["cases"])
    documents = {}
    for topic, rows in collections:
        for row in rows:
            url = row.get("url", "")
            if not url.startswith("https://") or not row.get("summary"):
                continue
            key = url_key(url)
            if key in documents:
                continue
            doc = {field: row[field] for field in ("title", "summary", "url", "kind", "author", "date", "graphLabel",
                                                   "platform", "topic", "refs", "facts") if row.get(field)}
            doc.setdefault("kind", "unknown")
            doc.setdefault("platform", urlsplit(url).hostname)
            if topic:
                doc.setdefault("topic", topic)
            documents[key] = doc
    return list(documents.values())
