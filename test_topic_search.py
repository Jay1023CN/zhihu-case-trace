import unittest
from unittest.mock import patch

from topic_search import Footnotes, find_topic


class TopicSearchTests(unittest.TestCase):
    def test_only_named_external_links_in_footnotes(self):
        parser = Footnotes()
        parser.feed('''
            <a class="external text" href="https://unrelated.invalid">正文链接</a>
            <li id="cite&#95;note-a"><a class="external" href="https://archive.invalid">页面存档备份</a>
            <a class="external text" href="https://source.invalid/report"><i>实际</i>报道</a></li>
            <li id="cite_note-b"><a class="external text" href="http://source.invalid/old">旧网址</a></li>
        ''')
        self.assertEqual(parser.citations, [("cite_note-a", "https://source.invalid/report", "实际报道")])

    @patch("topic_search.wiki_api")
    def test_shared_external_source_and_unconfirmed_groups(self, api):
        rows = [{"title": n, "pageid": i, "snippet": "开放话题的相关资料"} for i, n in enumerate(["甲页", "乙页"], 1)]
        html = '<p>开放话题有两项实际来源。<sup class="reference"><a href="#cite_note-1">1</a></sup>'
        html += '<sup class="reference"><a href="#cite_note-2">2</a></sup></p>'
        html += '<li id="cite_note-1"><a class="external text" href="https://source.invalid/a">调查报告</a></li>'
        html += '<li id="cite_note-2"><a class="external text" href="https://source.invalid/b">调查报告</a></li>'
        api.side_effect = lambda payload: ({"query": {"search": rows}} if payload["action"] == "query"
                                           else {"parse": {"text": html}})
        case = find_topic("开放话题")["case"]
        self.assertEqual(len(case["documents"]), 4)
        self.assertEqual(case["groups"], [])
        self.assertEqual(len(case["edges"]), 4)
        self.assertTrue(all(e["relation"] == "reference" and "#cite_note-" in e["sourceUrl"] for e in case["edges"]))

    @patch("topic_search.wiki_api")
    def test_question_requires_terms_in_text_and_cites_matching_sentence(self, api):
        rows = [{"title": "甲壳", "pageid": 9, "snippet": "某种甲壳是蓝色的"},
                {"title": "蓝色剧集", "pageid": 10, "snippet": '<span class="searchmatch">蓝色</span>电影'}]
        page = '<p>由于色素，这种甲壳是蓝色的。<sup class="reference"><a href="#cite_note-1">1</a></sup>'
        page += '这一种生物也会迁移。<sup class="reference"><a href="#cite_note-2">2</a></sup></p>'
        page += '<li id="cite_note-1"><a class="external text" href="https://source.invalid/color">色素论文</a></li>'
        page += '<li id="cite_note-2"><a class="external text" href="https://source.invalid/range">迁移论文</a></li>'
        api.side_effect = lambda payload: ({"query": {"search": rows}} if payload["action"] == "query"
                                           else {"parse": {"text": page}})
        case = find_topic("为什么甲壳是蓝色的")["case"]
        self.assertEqual(api.call_args_list[0].args[0]["srsearch"], "甲壳 蓝色")
        self.assertEqual([d["title"] for d in case["documents"]], ["甲壳", "色素论文"])
        self.assertEqual(len(case["edges"]), 1)
        self.assertIn("这种甲壳是蓝色的", case["edges"][0]["reasons"][0])
        self.assertNotIn("迁移", case["documents"][0]["summary"])

    @patch("topic_search.wiki_api")
    def test_article_level_citation_does_not_claim_sentence_support(self, api):
        rows = [{"title": "石拱桥", "pageid": 12, "snippet": "石拱桥的结构"}]
        page = '<p>石拱桥适用于此地。</p>'
        page += '<li id="cite_note-1"><a class="external text" href="https://source.invalid/arch">石拱桥调查</a></li>'
        page += '<li id="cite_note-2"><a class="external text" href="https://source.invalid/town">乡镇风景</a></li>'
        api.side_effect = lambda payload: ({"query": {"search": rows}} if payload["action"] == "query"
                                           else {"parse": {"text": page}})
        case = find_topic("石拱桥")["case"]
        self.assertEqual(len(case["edges"]), 1)
        self.assertIn("尚未定位", case["edges"][0]["reasons"][0])

    @patch("topic_search.wiki_api", return_value={"query": {"search": []}})
    def test_no_results(self, api):
        self.assertIsNone(find_topic("空话题")["case"])

    @patch("topic_search.search")
    def test_single_zhihu_hit_is_visible(self, search):
        search.return_value = [{"title": "原条目", "url": "https://www.zhihu.com/question/12/answer/13",
                                "summary": "官方返回摘要", "kind": "unknown", "author": "作者"}]
        case = find_topic("关键词", "test-secret")["case"]
        self.assertEqual(case["sourceProvider"], "知乎官方搜索")
        self.assertEqual(case["stats"]["documents"], 1)
        self.assertEqual(case["groups"], [])
