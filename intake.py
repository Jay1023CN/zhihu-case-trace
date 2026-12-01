import re
from urllib.parse import urlsplit

from engine import solve, url_key


def excerpt_signals(body):
    text = body.lower()
    result = set()
    for match in re.finditer(r"(?<!\d)([345]\d[06789]0)\s*(ti)?[ \t]*(laptop|笔记本)?[ \t]*(\d{1,3})?\s*(?:gb|g)?", text):
        if not (match[2] or match[3] or match[4] or "rtx" in text[max(0, match.start()-5):match.start()]):
            continue
        family = match[1] + ("ti" if match[2] else "") + ("-laptop" if match[3] else "")
        if match[4]:
            result.add("gpu:" + family + "-" + match[4])
    for m in re.finditer(r"(deepseek(?:[- ]?(?:r1|v3\.1))?|qwen2\.5[- ]?coder)[\s:：-]*(\d+)\s*b", text):
        name = m[1].replace(" ", "-")
        if name == "deepseek-r1" and m[2] == "14":
            name = "deepseek"
        result.add(f"model:{name}-{m[2]}b")
    if re.search(r"(?:70\s*b.{0,12}蒸馏|蒸馏.{0,12}70\s*b)", text):
        result.add("model:distill-70b")
    for m in re.finditer(r"(?<![\d.])(\d+(?:\.\d+)?)\s*(?:tokens?|toks?)\s*(?:/\s*s|每秒)", text):
        result.add(f"speed:{m[1]}tok/s")
    for m in re.finditer(r"(\d+(?:\.\d+)?)\s*g(?:b)?\s*(系统内存|显存)|(系统内存|显存)[^。\d]{0,13}(\d+(?:\.\d+)?)\s*g(?:b)?", text):
        kind, number = (m[2], m[1]) if m[1] else (m[3], m[4])
        result.add(f"{'ram' if kind == '系统内存' else 'vram'}:{number}gb")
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


def analyze(payload):
    if not isinstance(payload, dict):
        raise ValueError("输入必须是对象")
    inputs = payload.get("documents")
    if not isinstance(inputs, list) or not 2 <= len(inputs) <= 20:
        raise ValueError("一次粘贴 2 至 20 条材料")
    case_title = clean(payload.get("title", ""), 100) or "本次导入的材料"
    docs, seen = [], set()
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
        kind = row.get("kind", "unknown")
        if kind not in ("unknown", "original", "report", "repost", "mirror"):
            raise ValueError("材料类型不受支持")
        signals = excerpt_signals(title + " " + summary)
        refs = []
        if kind in ("report", "repost", "mirror"):
            for ref in re.findall(r'https://[^\s<>，。；）\]"`]+', summary):
                ref = source_url(ref.rstrip(".,;)"))
                if url_key(ref) != key:
                    refs.append({"url": ref, "evidence": "导入片段包含此来源链接，且标为转述/转载。"})
        docs.append({"id": f"input-{i}", "title": title, "url": url, "summary": summary,
                     "platform": urlsplit(url).hostname, "kind": "mirror" if kind == "repost" else kind,
                     "author": clean(row.get("author", ""), 100),
                     "facts": {"片段提取": "；".join(signals)} if signals else {},
                     "signals": signals, "refs": refs})
    case = {"id": "import", "title": case_title,
            "description": "从你粘贴的片段识别测试指纹和引用关系。",
            "caseNote": "没有抓取原页。材料类型来自你的选择；关联证据不足的记录会保持未确认。",
            "documents": docs}
    return solve(case)[0]
