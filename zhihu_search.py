import argparse
import json
import os
import sys
import time
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from intake import source_url


ENDPOINT = "https://developer.zhihu.com/api/v1/content/zhihu_search"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def parse_response(payload):
    if payload["Code"] not in (0, "0"):
        raise ValueError("知乎搜索没有返回成功结果，错误码：" + str(payload["Code"]))
    rows = payload["Data"]["Items"]
    return [{"title": row["Title"], "url": source_url(row["Url"]),
             "summary": (row.get("ContentText") or "").strip()[:5000], "kind": "unknown"}
            for row in rows if row.get("Title") and row.get("Url") and row.get("ContentText")]


def search(query, secret):
    request = Request(ENDPOINT + "?" + urlencode({"Query": query, "Count": 10}),
                      headers={"Authorization": "Bearer " + secret,
                               "X-Request-Timestamp": str(int(time.time())),
                               "Content-Type": "application/json"})
    with build_opener(NoRedirect()).open(request, timeout=10) as response:
        return parse_response(json.load(response))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="通过官方只读 API 获取知乎候选材料")
    parser.add_argument("query")
    args = parser.parse_args()
    secret = os.environ.get("ZHIHU_ACCESS_SECRET")
    if not secret:
        sys.exit("未设置 ZHIHU_ACCESS_SECRET；可继续使用已标注案例和手动导入。")
    print(json.dumps({"title": args.query, "documents": search(args.query, secret)}, ensure_ascii=False, indent=2))
