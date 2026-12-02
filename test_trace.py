import unittest
from copy import deepcopy
from itertools import permutations

from engine import compare, load, solve, url_key, workbench
from intake import analyze, excerpt_signals
from zhihu_search import parse_response


def doc(name, kind="unknown", refs=(), signals=()):
    return {"id": name, "title": "实验 " + name, "summary": name * 3,
            "kind": kind, "url": "https://example.com/" + name,
            "refs": [{"url": "https://example.com/" + r, "evidence": "材料点名"} for r in refs],
            "signals": signals}


class TraceTest(unittest.TestCase):
    def test_verified_public_case(self):
        cases = workbench()["cases"]
        self.assertEqual([c["stats"]["documents"] for c in cases], [6, 5, 5, 5])
        groups = [set(g["documents"]) for g in cases[0]["groups"]]
        self.assertIn({"z5060", "s120", "swork", "sbook"}, groups)
        self.assertIn({"zreview"}, groups)
        self.assertEqual(cases[0]["unresolved"], ["zadvice"])
        self.assertEqual(cases[3]["stats"]["experiments"], 2)
        self.assertEqual(cases[3]["unresolved"], ["ce-cas"])
        self.assertEqual({e["to"] for e in cases[3]["edges"] if e["relation"] == "reference"},
                         {"ce-nature", "ce-science"})

    def test_eval_pair_count(self):
        eval_result = workbench()["evaluation"]
        self.assertEqual((eval_result["pairs"], eval_result["positive"], eval_result["negative"]), (30, 15, 15))
        self.assertEqual([len(case["pairs"]) for case in eval_result["sweep"]], [10, 10, 10])
        self.assertEqual(eval_result["engine"]["tp"], 15)
        self.assertEqual(eval_result["baseline"]["tp"], 3)

    def test_zhihu_article_normalization(self):
        self.assertEqual(url_key("https://www.zhihu.com/tardis/zm/art/123?x=1"),
                         url_key("https://zhuanlan.zhihu.com/p/123"))

    def test_external_query_can_identify_article(self):
        self.assertNotEqual(url_key("https://news.ycombinator.com/item?id=1"),
                            url_key("https://news.ycombinator.com/item?id=2"))
        self.assertEqual(url_key("https://example.com/a?utm_campaign=x"),
                         url_key("https://example.com/a"))
        self.assertNotEqual(url_key("https://example.com/a?source=one"),
                            url_key("https://example.com/a?source=two"))
        self.assertNotEqual(url_key("https://example.com:9443/a"), url_key("https://example.com/a"))

    def test_transitive_report(self):
        docs = [doc("a", "original"), doc("b", "report", ["a"]), doc("c", "report", ["b"])]
        case, _ = solve({"documents": docs})
        self.assertEqual(case["groups"][0]["documents"], ["a", "b", "c"])

    def test_two_refusal_modes(self):
        docs = [doc("a", "original"), doc("b", "original"), doc("c", "report", ["a", "b"])]
        case, _ = solve({"documents": docs})
        self.assertEqual(case["unresolved"], ["c"])
        self.assertEqual(len(case["groups"]), 2)
        self.assertEqual(compare(doc("x", "report", ["y"]), doc("y", "report", ["x"])).relation, "unknown")

    def test_ambiguous_repost_stays_unresolved_in_every_order(self):
        shared = ["model:deepseek-14b", "speed:4tok/s", "ram:37gb", "probe:dingzhen"]
        docs = [doc("a", "original", signals=[*shared, "gpu:5060ti-16"]),
                doc("b", "original", signals=[*shared, "gpu:5070ti-16"]),
                doc("c", "mirror", signals=shared), doc("d", "report", ["a"])]
        for order in permutations(docs):
            case, _ = solve({"documents": order})
            self.assertEqual(case["unresolved"], ["c"])
            self.assertEqual({frozenset(g["documents"]) for g in case["groups"]},
                             {frozenset("ad"), frozenset("b")})

    def test_unrelated_hardware_survives(self):
        a, b = load("cases.json")[1]["documents"][0], load("cases.json")[1]["documents"][-1]
        clone = deepcopy(b)
        clone["title"] = a["title"]
        self.assertEqual(compare(a, clone).relation, "independent")

    def test_intake_builds_chain_not_hallucinates(self):
        a = "https://zhuanlan.zhihu.com/p/456"
        rows = [{"url": a, "title": "首份实验", "summary": "32B 测试", "kind": "original"},
                {"url": "https://example.com/1", "title": "使用记录", "summary": f"援引 {a} 的测试", "kind": "report"},
                {"url": "https://example.com/2", "title": "购买建议", "summary": "32B 性能"},
                ]
        result = analyze({"documents": rows})
        self.assertEqual(result["groups"][0]["documents"], ["input-1", "input-2"])
        self.assertEqual(result["unresolved"], ["input-3"])

    def test_signals_keep_memory_units_separate(self):
        a = excerpt_signals("5070 Ti 16GB，系统内存 37GB")
        self.assertIn("gpu:5070ti-16", a)
        self.assertIn("ram:37gb", a)
        self.assertNotIn("vram:37gb", a)

    def test_capacity_and_rate_require_their_own_units(self):
        self.assertEqual(excerpt_signals("RTX 5060 Ti 32 tokens/s"), ["speed:32tok/s"])
        self.assertEqual(excerpt_signals("RTX 5060 Ti 16GB 系统内存使用了37GB"),
                         ["gpu:5060ti-16", "ram:37gb"])
        self.assertEqual(excerpt_signals("带宽 400GB/s，显存：8GB，系统内存 64 GB"),
                         ["ram:64gb", "vram:8gb"])

    def test_reject_non_web_link(self):
        with self.assertRaises(ValueError):
            analyze({"documents":[{"url":"javascript:alert(1)"}, {}]})

    def test_official_adapter_fixture(self):
        sample = {"Code": 0, "Data": {"Items":[{"Title":"本地模型","ContentText":"公开摘要","Url":"https://zhuanlan.zhihu.com/p/10"}]}}
        self.assertEqual(parse_response(sample)[0]["kind"], "unknown")


if __name__ == "__main__":
    unittest.main()
