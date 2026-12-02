import argparse
import json
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from engine import url_key
from intake import source_url


ENDPOINT = "https://developer.zhihu.com/api/v1/content/zhihu_search"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class ZhihuQuotaExceeded(RuntimeError):
    def __init__(self):
        super().__init__("知乎搜索额度已用完。")


def parse_response(payload):
    code = str(payload["Code"])
    if code == "30002":
        raise ZhihuQuotaExceeded()
    if code != "0":
        raise ValueError("知乎搜索没有返回成功结果，错误码：" + code)
    rows = payload["Data"]["Items"]
    if not isinstance(rows, list):
        raise ValueError("知乎搜索结果 Items 应为数组")
    documents, seen = [], set()
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("知乎搜索结果条目应为对象")
        if not all(isinstance(row.get(key), str) and row[key].strip() for key in ("Title", "Url", "ContentText")):
            continue
        url = source_url(row["Url"])
        key = url_key(url)
        if key in seen:
            continue
        seen.add(key)
        author = row.get("AuthorName", "")
        if not isinstance(author, str):
            raise ValueError("知乎搜索结果的作者字段应为文字")
        documents.append({"title": row["Title"].strip()[:200], "url": url,
                          "summary": row["ContentText"].strip()[:5000], "kind": "unknown",
                          "author": author.strip()[:100]})
    return documents


def _get(endpoint, params, secret):
    request = Request(endpoint + "?" + urlencode(params),
                      headers={"Authorization": "Bearer " + secret,
                               "X-Request-Timestamp": str(int(time.time())),
                               "Content-Type": "application/json"})
    with build_opener(NoRedirect()).open(request, timeout=10) as response:
        return json.load(response)


def cli_command(path, *args):
    result = subprocess.run([path, *args, "--timeout", "10s"], capture_output=True, text=True, timeout=12)
    if result.returncode:
        message = result.stderr.strip() or result.stdout.strip() or "知乎 CLI 请求失败。"
        try:
            error = json.loads(message)
        except json.JSONDecodeError:
            raise ValueError(message) from None
        if isinstance(error, dict) and str(error.get("Code")) == "30002":
            raise ZhihuQuotaExceeded()
        raise ValueError(message)
    return json.loads(result.stdout)


def authenticated_cli():
    path = shutil.which("zhihu-cli")
    if not path and sys.platform == "darwin":
        installed = Path.home() / "Library/Application Support/zhihu-cli/current/zhihu-cli"
        if installed.is_file():
            path = str(installed)
    if not path:
        return None
    status = cli_command(path, "auth", "status")
    return path if status.get("source") == "keychain" else None


def search(query, secret=None, *, cli=None):
    if secret:
        return parse_response(_get(ENDPOINT, {"Query": query, "Count": 10}, secret))
    return parse_response(cli_command(cli, "search", "zhihu", "--query", query, "--count", "10"))


def check_quota(secret):
    requested = ("zhihu_search", "zhida_openai")
    payload = _get("https://developer.zhihu.com/api/v1/quota", {"APIIDs": ",".join(requested)}, secret)
    if payload["Code"] not in (0, "0"):
        raise ValueError("知乎额度查询失败，错误码：" + str(payload["Code"]))
    remaining = {row["APIID"]: row["RemainingQuota"] for row in payload["Data"]}
    return {key: remaining.get(key) for key in requested}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="通过官方只读 API 获取知乎候选材料")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("query", nargs="?")
    mode.add_argument("--quota", action="store_true", help="仅查询当日限免额度，不消耗业务额度；null 表示未返回配置")
    args = parser.parse_args()
    secret = os.environ.get("ZHIHU_ACCESS_SECRET")
    if not secret:
        sys.exit("未设置 ZHIHU_ACCESS_SECRET；可继续使用已标注案例和手动导入。")
    result = check_quota(secret) if args.quota else {"title": args.query, "documents": search(args.query, secret)}
    print(json.dumps(result, ensure_ascii=False, indent=2))
