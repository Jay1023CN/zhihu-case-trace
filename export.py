import json
from pathlib import Path

from engine import workbench


root = Path(__file__).resolve().parent
html = (root / "index.html").read_text(encoding="utf-8")
css = (root / "styles.css").read_text(encoding="utf-8")
js = (root / "app.js").read_text(encoding="utf-8")
data = json.dumps(workbench(), ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
html = html.replace('<link rel="stylesheet" href="./styles.css">', "<style>" + css + "</style>")
html = html.replace('<script defer src="./app.js"></script>', "")
if "</body>" not in html:
    raise SystemExit("缺少导出脚本插入位置")
html = html.replace("</body>", "<script>window.__TRACE_DATA__=" + data + ";\n" + js + "\n</script></body>")
dest = root / "preview" / "知乎案例溯源.html"
dest.parent.mkdir(exist_ok=True)
dest.write_text(html, encoding="utf-8")
print(dest)
