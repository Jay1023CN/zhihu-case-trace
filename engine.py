import json
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass
from itertools import combinations
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit

from learned import load_model
from review_gate import review_prediction


DATA = Path(__file__).resolve().parent / "data"
MODEL_FILE = DATA / "ranker_model_v2.json"
MODEL_REPORT = "ranker_report_v2.json"
MODEL_CORPUS = "ranker_corpus_v2.json"
WEIGHTS = {"gpu": 0.55, "rig": 0.7, "model": 1.0, "cost": 1.2,
           "probe": 2.2, "ram": 1.6, "vram": 1.3, "speed": 1.7, "outcome": 1.1}
FIELDS = {"gpu": "显卡", "rig": "机器", "model": "模型", "cost": "购卡价",
          "probe": "测试问题", "ram": "系统内存", "vram": "显存",
          "speed": "推理读数", "outcome": "运行现象"}
LABELS = {"duplicate": "同次测试 · 重发", "derived": "引用 · 非独立实测",
          "independent": "不同测试", "unknown": "未核实"}


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def normalize(text):
    return re.sub(r"[^\w]+|_", "", unicodedata.normalize("NFKC", text).lower())


def grams(text):
    text = normalize(text)
    return {text[i:i + 2] for i in range(len(text) - 1)}


def similarity(a, b):
    aa, bb = grams(a), grams(b)
    return len(aa & bb) / len(aa | bb) if aa or bb else 0.0


def url_key(url):
    p = urlsplit(url)
    host = (p.hostname or "").removeprefix("www.")
    path = p.path.rstrip("/")
    if host in {"zhihu.com", "zhuanlan.zhihu.com"}:
        article = re.search(r"/(?:p|art)/(\d+)$", path)
        answer = re.search(r"/(?:answer|ans)/(\d+)$", path)
        if article:
            return ("zhihu.com", "/p/" + article[1])
        if answer:
            return ("zhihu.com", "/answer/" + answer[1])
    tracking = {"fbclid", "gclid", "spm", "referrer", "source", "from"}
    parameters = sorted((k, v) for k, v in parse_qsl(p.query, keep_blank_values=True)
                        if not k.lower().startswith("utm_") and k.lower() not in tracking)
    return host, path + (("?" + urlencode(parameters)) if parameters else "")


def split_signals(values):
    result = {}
    for value in values:
        name, _, entry = value.partition(":")
        if entry:
            result.setdefault(name, set()).add(entry)
    return result


@dataclass(frozen=True)
class Pair:
    relation: str
    score: float
    reasons: tuple


def compare(a, b):
    ref_ab = [x["evidence"] for x in a.get("refs", []) if url_key(x["url"]) == url_key(b["url"])]
    ref_ba = [x["evidence"] for x in b.get("refs", []) if url_key(x["url"]) == url_key(a["url"])]
    if ref_ab and ref_ba:
        return Pair("unknown", 0, ("双方互引，不能据此确定方向",))
    if ref_ab or ref_ba:
        dependent = a if ref_ab else b
        if dependent["kind"] == "original":
            return Pair("unknown", 0, ("自述实测同时引用了另一篇，引用不等于沿用测试结果",))
        return Pair("derived", 1.0, tuple(ref_ab or ref_ba))

    x, y = split_signals(a.get("signals", [])), split_signals(b.get("signals", []))
    overlaps = {k: x[k] & y[k] for k in x.keys() & y.keys()}
    conflicts = {k for k in ("gpu", "rig", "model", "probe") if k in overlaps and not overlaps[k]}
    matching = sorted((k, sorted(v)) for k, v in overlaps.items() if v)
    names = [f"匹配{FIELDS[k]}：{' / '.join(v)}" for k, v in matching]
    if conflicts:
        state = "independent" if a["kind"] == b["kind"] == "original" else "unknown"
        return Pair(state, 0, ("已知条件不同：" + "、".join(FIELDS[k] for k in sorted(conflicts)),))
    title = similarity(a["title"], b["title"])
    body = similarity(a["summary"], b["summary"])
    fingerprint = sum(WEIGHTS[k] for k, _ in matching)
    has_anchor = any(k in {"probe", "speed", "ram"} for k, _ in matching)
    if a["kind"] == b["kind"] == "original" and (a.get("author") != b.get("author") or title < 0.9):
        return Pair("independent", 0, ("两份材料均为自述测试；没有足够的同源证据",))
    if title >= 0.88 and (fingerprint >= 2.3 or body > 0.80):
        return Pair("duplicate", 0.99, ("归一化标题高度重合", *names))
    if has_anchor and fingerprint >= 4.8:
        return Pair("duplicate", 0.89, ("多项测试指纹吻合；首发顺序未判定", *names))
    return Pair("unknown", 0, tuple(names[:2]) or ("没有足够的同源证据",))


def reference(a, b):
    return any(url_key(x["url"]) == url_key(b["url"]) for x in a.get("refs", []))


def model_candidates(docs, groups, edges):
    if not MODEL_FILE.is_file():
        return []
    model = load_model(MODEL_FILE)
    grouped = {key: row["id"] for row in groups for key in row["documents"]}
    confirmed = {frozenset((edge["from"], edge["to"])) for edge in edges}
    candidates = []
    for a, b in combinations(docs, 2):
        aa, bb = a["id"], b["id"]
        if (frozenset((aa, bb)) in confirmed or
            (aa in grouped and bb in grouped) or compare(a, b).relation != "unknown"):
            continue
        details = review_prediction(model, a, b)
        if details["decision"] == "candidate":
            candidates.append({"from": aa, "to": bb, "score": details["score"],
                               "reasons": details["signals"]})
    return sorted(candidates, key=lambda c: (-c["score"], c["from"], c["to"]))[:20]


def solve(case, independent_baseline=False):
    docs = case["documents"]
    by_id = {d["id"]: d for d in docs}
    links = []
    base_links = []
    for a, b in combinations(docs, 2):
        result = compare(a, b)
        ar, br = a["id"], b["id"]
        if result.relation == "derived" and reference(b, a):
            ar, br = br, ar
        if result.relation in {"derived", "duplicate"}:
            links.append((ar, br, result))
        if independent_baseline and max(similarity(a["title"], b["title"]),
            similarity(a["title"] + a["summary"], b["title"] + b["summary"])) >= 0.62:
            base_links.append((ar, br))

    target_map = {}
    for a, b, match in links:
        if match.relation == "derived":
            target_map.setdefault(a, set()).add(b)
    ambiguous = {x for x, targets in target_map.items() if len(targets) > 1}
    parent = {k: k for k in by_id}
    members = {k: {k} for k in by_id}

    def root(k):
        while parent[k] != k:
            k = parent[k]
        return k

    edges = []
    for a, b, match in sorted(links, key=lambda x: (-x[2].score, x[0], x[1])):
        if a in ambiguous or b in ambiguous:
            continue
        ra, rb = root(a), root(b)
        if ra != rb:
            ma, mb = members[ra], members[rb]
            if any(compare(by_id[i], by_id[j]).relation == "independent" for i in ma for j in mb):
                continue
            parent[ra] = rb
            mb.update(ma)
            del members[ra]
        edges.append({"from": a, "to": b, "relation": match.relation, "label": LABELS[match.relation],
                      "score": match.score, "reasons": list(match.reasons)})
    groups, unresolved = [], []
    for _, member_ids in sorted(members.items(), key=lambda row: min(list(by_id).index(k) for k in row[1])):
        ids = [d["id"] for d in docs if d["id"] in member_ids]
        originals = [k for k in ids if by_id[k]["kind"] == "original"]
        if originals:
            groups.append({"id": originals[0], "documents": originals + [k for k in ids if k not in originals]})
        else:
            unresolved.extend(ids)
    found = {**case, "groups": groups, "edges": edges, "unresolved": unresolved,
             "suggestions": model_candidates(docs, groups, edges),
             "stats": {"documents": len(docs), "baseline": len(docs),
                       "experiments": len(groups), "unresolved": len(unresolved)}}
    return found, base_links


def component_pairs(groups):
    return {tuple(sorted(pair)) for group in groups for pair in combinations(group, 2)}


def baseline_pairs(ids, links):
    groups = [{k} for k in ids]
    for a, b in links:
        ga = next(g for g in groups if a in g)
        gb = next(g for g in groups if b in g)
        if ga is not gb:
            ga.update(gb)
            groups.remove(gb)
    return component_pairs(groups)


def metrics(gold, pred, universe):
    tp, fp, fn = len(gold & pred), len((pred - gold) & universe), len(gold - pred)
    precision = tp / (tp + fp) if tp + fp else 0
    recall = tp / (tp + fn) if tp + fn else 0
    return dict(tp=tp, fp=fp, fn=fn, tn=len(universe) - tp - fp - fn, precision=precision, recall=recall,
                f1=2 * precision * recall / (precision + recall) if precision + recall else 0)


def workbench():
    cases, reports, sweep = [], [], []
    counts = Counter()
    labels = load("labels.json")
    for case in load("cases.json"):
        solved, baseline = solve(case, True)
        annotation = labels[case["id"]]
        gold = component_pairs(annotation["clusters"])
        known_ids = {k for g in annotation["clusters"] for k in g}
        universe = component_pairs([known_ids])
        algorithm = component_pairs([g["documents"] for g in solved["groups"]])
        simple = baseline_pairs([d["id"] for d in case["documents"]], baseline)
        cases.append(solved)
        docs_by_id = {d["id"]: d for d in case["documents"]}
        sweep.append({"known": sorted(known_ids), "gold": [sorted(g) for g in annotation["clusters"]],
            "pairs": [[a, b, round(max(similarity(docs_by_id[a]["title"], docs_by_id[b]["title"]),
                similarity(docs_by_id[a]["title"] + docs_by_id[a]["summary"],
                           docs_by_id[b]["title"] + docs_by_id[b]["summary"])), 4)]
                      for a, b in combinations(sorted(known_ids), 2)]})
        reports.append((case["id"], gold, algorithm, simple, universe))
        counts.update(pairs=len(universe), positive=len(gold), negative=len(universe) - len(gold))
    g, e, b, u = ({(cid, *pair) for cid, *sets in reports for pair in sets[i]} for i in range(4))
    evaluation = {**counts, "sweep": sweep, "baseline": metrics(g, b, u), "engine": metrics(g, e, u),
        "notes": ["数据是 3 组人工整理的开发集，不是盲测；链接和测试指纹由人工从公开页面提取。",
                  "基线：用标题或标题加摘要的字符二元组相似度（Jaccard ≥ 0.62）连通归组，没有调用大模型。",
                  "指标按文章对计算：两篇是否沿用同一项测试。来源未确认的不计入。",
                  "没有用真实硬件复测，也没有做外部评测或模型微调。"]}
    result = {"cases": cases, "evaluation": evaluation}
    if (DATA / MODEL_REPORT).is_file():
        report = load(MODEL_REPORT)
        test = report["splits"]["test"]
        annotations = test["ranker"]["case_labels"]
        examples = []
        corpus = load(MODEL_CORPUS)
        model = load_model(MODEL_FILE)
        for row in corpus["cases"]:
            if row["split"] != "test":
                continue
            known = {d: i for i, group in enumerate(row["clusters"]) for d in group}
            for a, b in combinations(row["documents"], 2):
                if a["id"] not in known or b["id"] not in known:
                    continue
                details = review_prediction(model, a, b)
                gold = known[a["id"]] == known[b["id"]]
                if gold:
                    examples.append({"case": row["id"], "a": a, "b": b, "model": details})
        chosen = ([x for x in examples if x["model"]["decision"] == "candidate"][:2] +
                  [x for x in examples if x["model"]["decision"] == "abstain"][:1])
        previous = load("ranker_v1/ranker_report.json")["splits"]["test"]
        result["modelEvaluation"] = {"test": test, "priorTest": previous,
            "sizes": {name: sum(sum(c.values()) for c in split["ranker"]["case_labels"].values())
                      for name, split in report["splits"].items()},
            "caseCount": len(annotations),
            "positive": sum(x["positive"] for x in annotations.values()),
            "negative": sum(x["negative"] for x in annotations.values()),
            "examples": chosen, "audit": load("ranker_audit_report.json") if (DATA / "ranker_audit_report.json").is_file() else None}
    return result


if __name__ == "__main__":
    print(json.dumps(workbench()["evaluation"], ensure_ascii=False, indent=2))
