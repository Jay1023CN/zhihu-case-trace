import re
from urllib.parse import urlsplit

from engine import solve, url_key
from learned import RATE


def excerpt_signals(body):
    text = body.lower()
    result = set()
    for match in re.finditer(r"(?<!\d)([345]0[56789]0)\s*(ti)?[ \t]*(laptop|笔记本)?[ \t]*(\d{1,3})\s*g(?:b)?(?![a-z0-9/])", text):
        family = match[1] + ("ti" if match[2] else "") + ("-laptop" if match[3] else "")
        result.add("gpu:" + family + "-" + match[4])
    for m in re.finditer(r"(deepseek(?:[- ]?(?:r1|v3\.1))?|qwen2\.5[- ]?coder)[\s:：-]*(\d+)\s*b", text):
        name = m[1].replace(" ", "-")
        if name == "deepseek-r1" and m[2] == "14":
            name = "deepseek"
        result.add(f"model:{name}-{m[2]}b")
    if re.search(r"(?:70\s*b.{0,12}蒸馏|蒸馏.{0,12}70\s*b)", text):
        result.add("model:distill-70b")
    for match in re.finditer(RATE + r"|(\d+(?:\.\d+)?)\s*(?:tokens?|toks?)\s*每秒", text, re.ASCII):
        result.add(f"speed:{match[1] or match[2]}tok/s")
    capacity = r"(\d+(?:\.\d+)?)\s*gb?(?![a-z0-9/])"
    label = r"(系统内存|显存)"
    qualifier = r"\s*(?:占用|用量|使用量|使用|用到|用了|用掉|峰值|读数|容量)?\s*(?:约为|达到|高达|为|是|约|了|：|:)?\s*"
    prefix = re.compile(label + qualifier + capacity)
    memory = prefix.findall(text)
    remaining = prefix.sub("；", text)
    memory.extend((kind, n) for n, kind in re.findall(capacity + r"\s*" + label, remaining))
    result.update(f"{'ram' if kind == '系统内存' else 'vram'}:{n}gb" for kind, n in memory)
    if "丁真是谁" in text:
        result.add("probe:dingzhen")
    return sorted(result)


def clean(value, maximum):
    if not isinstance(value, str):
        raise ValueError("标题、网址和片段必须是文字")
    value = value.strip()
    if len(value) > maximum:
        raise ValueError(f"每个字段最多 {maximum} 字")
    return value


def source_url(value):
    link = clean(value, 1000)
    info = urlsplit(link)
    if (info.scheme != "https" or not info.hostname or info.username or info.password
            or any(x.isspace() for x in link) or "\\" in link):
        raise ValueError("请输入没有账号信息的 HTTPS 原文链接")
    return link


def analyze(payload, *, minimum=2, reference_library=()):
    if not isinstance(payload, dict):
        raise ValueError("输入必须是对象")
    inputs = payload.get("documents")
    if not isinstance(inputs, list) or not minimum <= len(inputs) <= 20:
        raise ValueError(f"一次粘贴 {minimum} 至 20 条材料")
    case_title = clean(payload.get("title", ""), 100) or "本次导入的材料"
    docs, seen = [], set()
    known_urls = {url_key(row["url"]): row for row in reference_library}
    for i, row in enumerate(inputs, 1):
        if not isinstance(row, dict):
            raise ValueError("每条材料必须是对象")
        url = source_url(row.get("url", ""))
        key = url_key(url)
        if key in seen:
            raise ValueError("同一原文链接重复，请合并这两条片段")
        seen.add(key)
        title, summary = clean(row.get("title", ""), 200), clean(row.get("summary", ""), 5000)
        if not title or not summary:
            raise ValueError("每条材料都要有标题和可核对片段")
        known = known_urls.get(key, {})
        kind = known.get("kind", row.get("kind", "unknown"))
        if kind not in ("unknown", "original", "report", "repost", "mirror"):
            raise ValueError("材料类型不受支持")
        signals = excerpt_signals(title + " " + summary)
        refs = {url_key(ref["url"]): ref for ref in known.get("refs", [])}
        evidence = ("导入片段包含此来源链接，且标为转述/转载。"
                    if kind in ("report", "repost", "mirror") else "导入片段中出现了这条公开来源链接。")
        for ref in re.findall(r'https://[^\s<>，。；）\]"`]+', summary):
            ref = source_url(ref.rstrip(".,;)"))
            target = url_key(ref)
            if target != key:
                refs.setdefault(target, {"url": ref, "evidence": evidence})
        docs.append({"id": f"input-{i}", "title": title, "url": url, "summary": summary,
                     "platform": urlsplit(url).hostname, "kind": "mirror" if kind == "repost" else kind,
                     "author": clean(row.get("author", ""), 100),
                     "facts": {"片段提取": "；".join(signals)} if signals else {},
                     "signals": signals, "refs": list(refs.values())})
    cited = {url_key(ref["url"]) for doc in docs for ref in doc["refs"]}
    for key, row in known_urls.items():
        if len(docs) == 20:
            break
        if key in seen:
            continue
        if key in cited or any(url_key(ref["url"]) in seen for ref in row.get("refs", [])):
            docs.append({**row, "id": f"input-{len(docs)+1}", "onlineSource": "资料库补充出处"})
    case = {"id": "import", "title": case_title,
            "description": "从你粘贴的片段识别测试指纹和引用关系。",
            "caseNote": "没有抓取原页。材料类型来自你的选择；关联证据不足的记录会保持未确认。",
            "documents": docs}
    return solve(case)[0]
