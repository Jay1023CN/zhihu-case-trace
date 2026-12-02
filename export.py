import base64
import json
from html import escape
from pathlib import Path

from engine import workbench


root = Path(__file__).resolve().parent
html = (root / "index.html").read_text(encoding="utf-8")
css = (root / "styles.css").read_text(encoding="utf-8")
cover = "assets/case-covers.webp"
encoded_cover = base64.b64encode((root / cover).read_bytes()).decode("ascii")
css = css.replace(f"./{cover}", f"data:image/webp;base64,{encoded_cover}")
workspace_style = (root / "zine-workspace.css").read_text(encoding="utf-8")
html = html.replace('<link rel="stylesheet" href="./zine-workspace.css">', "<style>" + workspace_style + "</style>")
license_text = []
for family, notice in [("google-sans", "Google-Sans-OFL.txt"), ("noto-sans-sc", "Noto-Sans-SC-OFL.txt")]:
    filename = f"assets/{family}.woff2"
    encoded = base64.b64encode((root / filename).read_bytes()).decode("ascii")
    css = css.replace(f"./{filename}", f"data:font/woff2;base64,{encoded}")
    license_text.append((root / "assets" / notice).read_text(encoding="utf-8"))
license_text.append((root / "docs" / "interface-licenses.txt").read_text(encoding="utf-8"))
html = html.replace('href="./docs/interface-licenses.txt"', 'href="#embedded-licenses"')
html = html.replace("</body>", '<details class="frame foot" id="embedded-licenses"><summary>开源许可</summary><pre style="white-space:pre-wrap">' +
                    escape("\n\n".join(license_text)) + "</pre></details></body>")
scripts = ("local_index.js", "claim_alignment.js", "paste_import.js", "app.js")
js = "\n".join((root / script).read_text(encoding="utf-8") for script in scripts)
data = json.dumps(workbench(), ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
html = html.replace('<link rel="stylesheet" href="./styles.css">', "<style>" + css + "</style>")
for script in scripts:
    html = html.replace(f'<script defer src="./{script}"></script>', "")
if "</body>" not in html:
    raise SystemExit("缺少导出脚本插入位置")
html = html.replace("</body>", "<script>window.__TRACE_DATA__=" + data + ";\n" + js + "\n</script></body>")
dest = root / "preview" / "知乎案例溯源.html"
dest.parent.mkdir(exist_ok=True)
dest.write_text(html, encoding="utf-8")
print(dest)
