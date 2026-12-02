"""生成 README 用的横幅、章节标题与卡片图（SVG 渲染成 PNG，GitHub 手机端对 SVG 不稳）。
用法：python3 docs/readme_art.py   需要 playwright（pip install playwright && playwright install chromium）"""
import html, os, re, sys
from pathlib import Path
OUT = Path(__file__).parent / "assets"
OUT.mkdir(exist_ok=True)
INK, YEL, BLUE, PINK, PAPER, GREEN = "#121215", "#ffe500", "#1b3bff", "#ff3898", "#f6f4ee", "#22d688"
FONT = "'PingFang SC','Hiragino Sans GB','Noto Sans SC','Microsoft YaHei',sans-serif"
MONO = "'SF Mono',Menlo,Consolas,monospace"
def esc(s): return html.escape(s)
def T(x, y, s, size=20, w=800, fill=INK, anchor="start", font=FONT, extra="", textlength=None):
    if textlength: extra += f' textLength="{textlength}" lengthAdjust="spacingAndGlyphs"'
    return f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{w}" fill="{fill}" text-anchor="{anchor}" font-family="{font}" {extra}>{esc(s)}</text>'
def box(x, y, w, h, fill="#fff", sh=8, stroke=3, rot=0, r=0):
    tr = f' transform="rotate({rot} {x+w/2} {y+h/2})"' if rot else ""
    return (f'<g{tr}><rect x="{x+sh}" y="{y+sh}" width="{w}" height="{h}" rx="{r}" fill="{INK}"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{INK}" stroke-width="{stroke}"/></g>')
def svg(w, h, body, title):
    grid = f'<pattern id="g" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="{INK}" stroke-opacity=".06"/></pattern>'
    dots = f'<pattern id="d" width="12" height="12" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="{INK}" fill-opacity=".55"/></pattern>'
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img" aria-label="{esc(title)}">'
            f'<defs>{grid}{dots}</defs><rect width="{w}" height="{h}" fill="{PAPER}"/><rect width="{w}" height="{h}" fill="url(#g)"/>{body}</svg>')
files = {}

# ---- banner ----
b = f'<rect x="0" y="0" width="1600" height="26" fill="{INK}"/>' + "".join(f'<rect x="{x}" y="14" width="2" height="12" fill="{PAPER}"/>' for x in range(20, 1600, 40))
b += f'<rect x="560" y="60" width="300" height="230" fill="url(#d)" opacity=".35"/>'
b += T(70, 292, "S", 185, 900) + f'<circle cx="248" cy="222" r="52" fill="none" stroke="{PINK}" stroke-width="34"/>'
b += T(330, 292, "URCE", 185, 900, textlength=520)
b += box(70, 340, 640, 150, BLUE, 10, 4, -1.5) + T(100, 450, "案例溯源", 118, 900, "#fff", extra='transform="rotate(-1.5 390 415)"')
b += box(70, 500, 410, 58, YEL, 7, 3, -1.5) + T(92, 541, "ZHIHU CASE FILES", 34, 900, INK, font=FONT, extra='transform="rotate(-1.5 275 529)" letter-spacing="1"')
# right card: 6 -> 2
b += box(900, 150, 620, 330, "#fff", 12, 4, 1.0)
b += T(940, 218, "十篇“实测”刷屏，", 36, 900) + T(940, 262, "背后可能只有一次测试。", 36, 900)
for i in range(6):
    x = 934 + (i % 3) * 108; y = 292 + (i // 3) * 58
    b += box(x, y, 92, 46, "#fff", 4, 2.5) + T(x + 46, y + 31, f"转述 {i+1}", 18, 800, INK, "middle")
b += T(1286, 350, "→", 48, 900, BLUE, "middle")
b += box(1330, 286, 150, 62, YEL, 6, 3) + T(1405, 326, "原始出处 A", 22, 900, INK, "middle")
b += box(1330, 362, 150, 62, YEL, 6, 3) + T(1405, 402, "原始出处 B", 22, 900, INK, "middle")
b += T(940, 452, "6 篇文章，其实只有 2 份独立证据", 24, 900, BLUE)
b += f'<circle cx="940" cy="112" r="56" fill="{INK}" transform="translate(7 7)"/><circle cx="940" cy="112" r="56" fill="{PINK}" stroke="{INK}" stroke-width="4"/>'
b += T(940, 106, "黑客松", 16, 900, INK, "middle") + T(940, 146, "S3", 42, 900, INK, "middle")
b += T(70, 600, "把转述、重发和改写的文章归回原始出处，逐句核对读数，当场复算增幅。", 30, 800, INK)
b += T(70, 640, "每个结论都附原文链接；证据不够就留着，不硬凑。", 26, 600, "#55555e")
files["banner"] = svg(1600, 680, b, "知乎案例溯源：6 篇实测其实只有 2 份独立证据")

# ---- section headers ----
def header(name, num, title, sub, color):
    w, h = 1200, 120
    b = box(8, 10, 1170, 92, "#fff", 8, 4)
    b += f'<rect x="8" y="10" width="110" height="92" fill="{color}" stroke="{INK}" stroke-width="4"/>' + T(63, 76, num, 52, 900, INK if color != BLUE else "#fff", "middle", MONO)
    b += T(146, 62, title, 40, 900) + T(146, 90, sub, 20, 600, "#55555e")
    files[name] = svg(w, h, b, title)
header("sec-why", "01", "为什么做这个", "一份测试被十几个账号转述，看起来像“多方印证”", YEL)
header("sec-features", "02", "核心能力", "归组、核对、复算、体检、导览、导入", BLUE)
header("sec-shots", "03", "界面一览", "真实页面截图，不是效果图", PINK)
header("sec-results", "04", "实测结果", "数字怎么来的、边界在哪，都写在表里", YEL)
header("sec-how", "05", "它是怎么判的", "规则可复核，模型只负责提示候选", BLUE)
header("sec-start", "06", "快速开始", "三种方式，任选一种", PINK)
header("sec-docs", "07", "项目文档", "计划书、路演稿、复核报告", YEL)

# ---- feature cards 3x2 ----
feats = [("来源归组", "转述同一次测试的文章归成一组，出处放最前", YEL, "6 → 2"),
         ("逐句核对", "读数、单位、条件对照出处，给出判词", BLUE, "✓ ≠"),
         ("增幅复算", "“提升 122.6%”，用出处两个读数当场重算", PINK, "÷ ×"),
         ("全篇体检", "整篇读数一次过完，风险高的排前面", GREEN, "☰"),
         ("聚光灯导览", "30 秒四步，看懂完整工作流", YEL, "▶"),
         ("贴两篇对照", "粘贴网址与摘录，或导入知乎收藏夹", BLUE, "＋")]
cw, ch, gap = 380, 190, 30
b = ""
for i, (t, d, c, ic) in enumerate(feats):
    x = 14 + (i % 3) * (cw + gap); y = 14 + (i // 3) * (ch + gap)
    b += box(x, y, cw, ch, "#fff", 8, 3.5)
    b += f'<rect x="{x+22}" y="{y+22}" width="84" height="56" fill="{c}" stroke="{INK}" stroke-width="3"/>' + T(x + 64, y + 62, ic, 28, 900, "#fff" if c == BLUE else INK, "middle")
    b += T(x + 22, y + 118, t, 32, 900)
    # wrap desc at ~17 chars
    lines = [d[j:j + 18] for j in range(0, len(d), 18)]
    for k, ln in enumerate(lines[:2]): b += T(x + 22, y + 150 + k * 26, ln, 19, 600, "#55555e")
files["features"] = svg(1240, 2 * ch + gap + 36, b, "六项核心能力")

# ---- stat cards ----
stats = [("15/15", "开发集找回同源对", "基线 3/15 · 非盲测", YEL), ("0", "误合并", "开发集与外部新题均为 0", GREEN),
         ("1/3", "外部新题找回", "没带引用链接的转述漏掉", PINK), ("11/13", "逐句核对评审题", "字面匹配基线 3/13", BLUE)]
b = ""; sw = 280
for i, (big, lab, note, c) in enumerate(stats):
    x = 14 + i * (sw + 22)
    b += box(x, 14, sw, 200, c, 8, 3.5)
    col = "#fff" if c == BLUE else INK
    b += T(x + 22, 100, big, 66, 900, col) + T(x + 22, 142, lab, 24, 900, col) + T(x + 22, 176, note, 17, 600, col, extra='opacity=".85"')
files["stats"] = svg(1240, 240, b, "评测结果摘要")

# ---- how: pipeline ----
steps = [("链接归一", "去追踪参数，统一知乎键"), ("指纹抽取", "模型、内存、速度、价格"), ("约束归组", "引用优先，冲突拦截"), ("独立来源簇", "没证据的单独列出"), ("核对与复算", "逐句判词，增幅公式可见")]
b = ""; w5 = 218
for i, (t, d) in enumerate(steps):
    x = 14 + i * (w5 + 24)
    c = [YEL, "#fff", YEL, BLUE, PINK][i]
    b += box(x, 30, w5, 170, c, 7, 3.5) + T(x + 18, 74, f"0{i+1}", 22, 900, "#fff" if c == BLUE else INK, font=MONO)
    b += T(x + 18, 120, t, 28, 900, "#fff" if c == BLUE else INK) + T(x + 18, 154, d[:12], 16, 600, "#fff" if c == BLUE else "#44444c") + (T(x + 18, 176, d[12:], 16, 600, "#fff" if c == BLUE else "#44444c") if len(d) > 12 else "")
    if i < 4: b += T(x + w5 + 12, 125, "›", 40, 900, INK, "middle")
files["pipeline"] = svg(1240, 230, b, "判定流程：链接归一、指纹抽取、约束归组、来源簇、核对与复算")

# ---- render ----
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    br = p.chromium.launch(); ctx = br.new_context(device_scale_factor=2); pg = ctx.new_page()
    for name, s in files.items():
        m = re.search(r'viewBox="0 0 (\d+) (\d+)"', s)
        pg.set_viewport_size({"width": int(m[1]), "height": int(m[2])})
        inline = s.replace("<svg ", '<svg style="display:block" ', 1)
        pg.set_content('<body style="margin:0">' + inline + '</body>')
        pg.wait_for_timeout(120)
        pg.screenshot(path=str(OUT / f"{name}.png"))
    br.close()
print("ok", len(files))
