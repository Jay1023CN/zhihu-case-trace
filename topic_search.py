import json
import re
import time
import unicodedata
from functools import lru_cache
from hashlib import sha256
from html import unescape
from html.parser import HTMLParser
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request, urlopen

from engine import solve, url_key
from intake import analyze, source_url
from local_library import load_library
from zhihu_search import search


WIKI = "https://zh.wikipedia.org"


def wiki_api(params):
    query = urlencode({**params, "format": "json", "formatversion": 2, "uselang": "zh-hans"})
    return wiki_response(query, int(time.time()) // 900)


@lru_cache(maxsize=64)
def wiki_response(query, _quarter_hour):
    request = Request(WIKI + "/w/api.php?" + query,
                      headers={"User-Agent": "ZhihuSourceTrace/1.0 (local educational evidence reader)"})
    with urlopen(request, timeout=12) as response:
        result = json.load(response)
    if "error" in result:
        raise ValueError("中文维基百科返回错误：" + str(result["error"]["code"]))
    return result


class Footnotes(HTMLParser):
    def __init__(self):
        super().__init__()
        self.note = self.url = ""
        self.text = []
        self.citations = []
        self.passages = []
        self.paragraph = None
        self.in_marker = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "p":
            self.paragraph = []
        if self.paragraph is not None:
            if tag == "sup" and "reference" in attrs.get("class", "").split():
                self.in_marker = True
            if self.in_marker and tag == "a" and attrs.get("href", "").startswith("#cite_note"):
                self.paragraph.append("\x01" + attrs["href"][1:] + "\x02")
        if tag == "li" and attrs.get("id", "").startswith("cite_note"):
            self.note = attrs["id"]
        if self.note and tag == "a" and "external" in attrs.get("class", "").split():
            url = attrs.get("href", "")
            if url.startswith("//"):
                url = "https:" + url
            try:
                source_url(url)
                host, _ = url_key(url)
            except ValueError:
                return
            if host == "wikipedia.org" or host.endswith(".wikipedia.org"):
                return
            self.url, self.text = url, []

    def handle_data(self, data):
        if self.paragraph is not None and not self.in_marker:
            self.paragraph.append(data)
        if self.url:
            self.text.append(data)

    def handle_endtag(self, tag):
        if tag == "sup":
            self.in_marker = False
        if tag == "p" and self.paragraph is not None:
            paragraph = " ".join("".join(self.paragraph).split())
            marker = r"\x01([^\x02]+)\x02"
            for sentence in re.findall(r"[^。！？!?]+[。！？!?]*(?:\x01[^\x02]+\x02)*", paragraph):
                excerpt = re.sub(marker, "", sentence).strip()
                if excerpt:
                    self.passages.append((excerpt, re.findall(marker, sentence)))
            self.paragraph = None
        if tag == "a" and self.url:
            title = " ".join("".join(self.text).split())
            if (title and not re.fullmatch(r"\[?\d+\]?", title) and not title.startswith(("原始", "存档", "存檔", "封存", "网页存档", "網頁存檔", "页面存档", "頁面存檔"))
                    and not title.lower().startswith(("archived", "archive copy", "https://", "http://"))):
                self.citations.append((self.note, self.url, title[:200]))
                self.note = ""
            self.url = ""
        if tag == "li":
            self.note = ""


def query_terms(query):
    text = unicodedata.normalize("NFKC", query).casefold().strip("？?。!！ ")
    question = r"为什么|為什麼|为何|為何|怎么|怎麼|怎样|怎樣|如何|什么|什麼|是否"
    if re.search(question, text):
        text = re.sub(question + r"|会不会|會不會|是不是|有哪些|是|会|會|的|了", " ", text)
    terms = re.findall(r"[^\W_]+", text)
    return list(dict.fromkeys(terms)) or [query.casefold()]


def plain_text(value):
    return unescape(re.sub("<[^>]+>", "", value)).strip()


def covers_terms(text, terms):
    text = unicodedata.normalize("NFKC", text).casefold()
    return all(term in text for term in terms)


def read_article(row):
    markup = wiki_api({"action": "parse", "pageid": row["pageid"], "prop": "text",
                       "variant": "zh-cn", "disableeditsection": 1})
    parser = Footnotes()
    parser.feed(markup["parse"]["text"])
    parser.close()
    return parser


def wiki_materials(query):
    terms = query_terms(query)
    results = wiki_api({"action": "query", "list": "search", "srsearch": " ".join(terms),
                        "srlimit": 8, "srnamespace": 0, "srprop": "snippet"})
    ranked = []
    for row in results["query"]["search"]:
        snippet = row["snippet"]
        hits = set(re.findall(r'<span class="searchmatch">([^<>]+)</span>', snippet))
        if covers_terms(row["title"] + " " + plain_text(snippet), terms) or len(hits) >= len(terms):
            ranked.append(row)
    ranked.sort(key=lambda row: (row["title"].casefold() != terms[0], row["title"].casefold() not in terms))
    documents, sources = [], {}
    for row in ranked[:2]:
        page = read_article(row)
        title = row["title"]
        url = WIKI + "/wiki/" + quote(title.replace(" ", "_"))
        snippet = plain_text(row["snippet"])
        by_note = {note: (target_url, target_title) for note, target_url, target_title in page.citations}
        matched = [(sentence, notes) for sentence, notes in page.passages if covers_terms(sentence, terms)]
        if not matched and not covers_terms(snippet, terms) and not covers_terms(title, terms):
            continue
        matched.sort(key=lambda item: (not any(n in by_note for n in item[1]),
                                       not re.search("由于|因为|因為|原因|因此|造成|导致|導致", item[0])))
        selected = matched[:2]
        summary = " ".join(dict.fromkeys(sentence[:450] for sentence, _ in selected))
        article = {"id": "wiki-" + str(row["pageid"]), "title": title, "url": url, "platform": "中文维基百科",
                   "kind": "unknown", "summary": summary or snippet or "中文维基百科检索命中了条目标题。",
                   "refs": [], "facts": {"材料性质": "百科条目", "摘录范围": "正文匹配句" if selected else "检索摘要或标题"}}
        documents.append(article)
        citations = []
        for sentence, notes in selected:
            for note in notes:
                if note in by_note:
                    target_url, target_title = by_note[note]
                    citations.append((note, target_url, target_title,
                                      f"《{title}》的匹配原句“{sentence[:240]}”旁列有《{target_title}》的脚注。"))
        if not citations:
            for note, target_url, target_title in page.citations:
                if covers_terms(target_title, terms):
                    citations.append((note, target_url, target_title,
                                      f"《{title}》条目脚注列出《{target_title}》，尚未定位到与提问对应的具体句子。"))
        seen = set()
        for note, target_url, target_title, evidence in citations:
            key = url_key(target_url)
            if key in seen:
                continue
            seen.add(key)
            if key not in sources:
                sources[key] = {"id": "citation-" + str(len(sources) + 1), "title": target_title,
                                "url": target_url, "platform": urlsplit(target_url).hostname, "kind": "unknown",
                                "summary": "出处题名与网址取自百科条目的参考脚注，原页正文尚未核读。",
                                "facts": {"材料性质": "脚注所列外部出处"}, "refs": []}
            article["refs"].append({"url": target_url, "sourceUrl": url + "#" + quote(note), "evidence": evidence})
            if len(seen) == 3:
                break
    documents.sort(key=lambda article: (not article["refs"], article["title"].casefold() != query.casefold()))
    return documents + list(sources.values())


def find_topic(query, secret=None, *, cli=None):
    provider = "知乎官方搜索" if secret or cli else "中文维基百科"
    if secret or cli:
        rows = search(query, secret, cli=cli)
        case = analyze({"title": query[:100], "documents": rows}, minimum=1,
                       reference_library=load_library()) if rows else None
        description = f"知乎返回 {len(rows)} 篇材料。"
        if case and len(case["documents"]) > len(rows):
            description += f"按原文链接补充了 {len(case['documents']) - len(rows)} 篇已收录出处或转述。"
        note = "实时结果来自知乎返回的标题、原链接和摘要。原文网址能与已整理资料对应时，沿用收录的来源类型和引用依据。"
    else:
        docs = wiki_materials(query)
        description = f"围绕“{query}”检索到的公开材料与引用出处。"
        note = "先按提问中的内容词搜索，再核对条目正文、摘要或标题。优先摘录同句命中且附具名出处的原句；仅能确认条目级脚注时单独注明。外部正文尚未逐篇读过，结论以原文为准。"
        case = solve({"title": query, "documents": docs}, citations_only=True)[0] if docs else None
    if case:
        case.update({"id": "topic-" + sha256((provider + query).encode()).hexdigest()[:16], "title": query,
                     "sourceProvider": provider, "description": description,
                     "caseNote": note})
    return {"query": query, "provider": provider, "case": case,
            "message": f"已从{provider}取得 {len(case['documents'])} 篇材料。" if case else f"{provider}没有找到相关材料。"}
