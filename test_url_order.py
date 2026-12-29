import unittest

from engine import url_key
from intake import analyze


BASE = "https://example.test/evidence?"
LEFT = BASE + "step=A&step=B"
RIGHT = BASE + "step=B&step=A"


def original(url, letter):
    return {"url": url, "title": "合成独立测试" + letter,
            "summary": "记录甲的前向实验。" if letter == "甲" else "记录乙的反向实验。",
            "kind": "original"}


def report(*sources):
    return {"url": "https://example.test/report", "title": "合成流程转述",
            "summary": "材料引用 " + " 和 ".join(sources) + " 的记录。",
            "kind": "report"}


class OrderedQueryTest(unittest.TestCase):
    def test_repeated_query_names_keep_original_value_order(self):
        for first, second in [
            (LEFT, RIGHT),
            (BASE + "step=&step=A", BASE + "step=A&step="),
            (BASE + "step=%41&step=%42", BASE + "step=%42&step=%41"),
            (BASE + "step=A&step=B&step=A", BASE + "step=A&step=A&step=B"),
        ]:
            with self.subTest(first=first, second=second):
                self.assertNotEqual(url_key(first), url_key(second))

    def test_only_query_key_order_and_tracking_are_normalized(self):
        self.assertEqual(url_key(BASE + "z=9&step=%41&utm_medium=fixture&step=B"),
                         url_key(BASE + "step=A&step=B&z=9"))
        self.assertEqual(url_key(BASE + "step=A+B&step=C"), url_key(BASE + "step=A%20B&step=C"))

    def test_zhihu_id_alias_keeps_existing_identity(self):
        self.assertEqual(url_key("https://www.zhihu.com/tardis/zm/art/123?step=B&step=A"),
                         url_key("https://zhuanlan.zhihu.com/p/123"))
        self.assertEqual(url_key("https://zhihu.com/question/33/answer/44?step=A&step=B"),
                         url_key("https://www.zhihu.com/tardis/bd/ans/44"))

    def test_missing_reversed_source_is_not_falsely_cited(self):
        case = analyze({"documents": [original(LEFT, "甲"), report(RIGHT)]})
        self.assertEqual(case["groups"][0]["documents"], ["input-1"])
        self.assertEqual(case["unresolved"], ["input-2"])
        self.assertEqual(case["edges"], [])

    def test_distinct_ordered_sources_and_ambiguous_report(self):
        case = analyze({"documents": [original(LEFT, "甲"), original(RIGHT, "乙"), report(LEFT, RIGHT)]})
        self.assertEqual([g["documents"] for g in case["groups"]], [["input-1"], ["input-2"]])
        self.assertEqual(case["unresolved"], ["input-3"])
        self.assertEqual({e["relation"] for e in case["edges"]}, {"reference"})

    def test_true_citation_still_groups(self):
        case = analyze({"documents": [original(LEFT + "&z=9", "甲"),
                                      report(BASE + "z=9&step=%41&step=B&utm_source=fixture")]})
        self.assertEqual(case["groups"][0]["documents"], ["input-1", "input-2"])
        self.assertEqual(case["unresolved"], [])
        self.assertEqual(case["edges"][0]["relation"], "derived")


if __name__ == "__main__":
    unittest.main()
