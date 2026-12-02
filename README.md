<div align="center">

<img src="docs/assets/banner.png" alt="知乎案例溯源：6 篇实测，其实只有 2 份独立证据" width="100%" />

<br />

<p>
  <a href="https://hackathon-s3.event.zhihu.com/"><img src="https://img.shields.io/badge/知乎黑客松-S3_AI×知识与探索-1b3bff?style=for-the-badge" alt="知乎黑客松 S3" /></a>
  <img src="https://img.shields.io/badge/React_19-TypeScript-121215?style=for-the-badge&logo=react&logoColor=ffe500" alt="React 19 + TypeScript" />
  <img src="https://img.shields.io/badge/Python-标准库零依赖-ffe500?style=for-the-badge&logo=python&logoColor=121215" alt="Python 标准库" />
  <img src="https://img.shields.io/badge/开发集-15%2F15_·_误合并_0-22d688?style=for-the-badge" alt="开发集 15/15，误合并 0" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-ff3898?style=for-the-badge" alt="MIT License" /></a>
</p>

<p>
  <a href="#why">为什么做</a> ·
  <a href="#features">核心能力</a> ·
  <a href="#shots">界面</a> ·
  <a href="#results">实测结果</a> ·
  <a href="#how">原理</a> ·
  <a href="#start">快速开始</a> ·
  <a href="#docs">文档</a>
</p>

</div>

<br />

<a id="why"></a>
<img src="docs/assets/sec-why.png" alt="01 为什么做这个" width="100%" />

同一个硬件跑分、模型实测或科研结论，被十几个账号轮番转述、改写和搬运，信息流里看起来像“全网多方印证”，背后往往只有 **1～2 份真正的一手实验**。

**知乎案例溯源**把转述、重发和改写的文章归回它们的原始出处，告诉你背后到底有几份**独立证据**，还能**逐句核对读数**、**当场复算增幅**。每条结论都附原文链接和依据；证据不够就单独列出，**不硬凑**。

<br />

<a id="features"></a>
<img src="docs/assets/sec-features.png" alt="02 核心能力" width="100%" />

<img src="docs/assets/features.png" alt="来源归组、逐句核对、增幅复算、全篇体检、聚光灯导览、贴两篇对照" width="100%" />

| 能力 | 做什么 | 看点 |
| :--- | :--- | :--- |
| **来源归组** | 转述同一次测试的文章归成一组，原始出处放最前 | 左侧分组，右侧双页对照摊开 |
| **逐句核对** | 提取读数、单位、测试条件，对照出处给出判词 | 一致 / 数值不同 / 条件不同，原文里的读数标亮 |
| **增幅复算** | 文章写“提升 122.6%”，调出处的两个读数现场重算 | 柱状对比，可换基准，公式全程可见 |
| **全篇体检** | 一次扫完整篇文章的数值主张，风险高的排前面 | 点任意一条展开双栏证据对照 |
| **聚光灯导览** | 30 秒四步，看懂完整流程 | 自动聚焦关键区域，`← / → / Esc` 切换 |
| **贴两篇对照** | 粘贴两篇文章的网址和摘录，或导入 JSON、知乎公开收藏夹 | 本地分析不上传，纸本 / 暗房双主题 |

<br />

<a id="shots"></a>
<img src="docs/assets/sec-shots.png" alt="03 界面一览" width="100%" />

<p align="center"><img src="docs/assets/shot-hero.png" alt="首页：输入话题，或点热搜词直接看案例" width="100%" /><br /><sub>首页：搜一个想核实的话题，或直接打开本期案例</sub></p>

<p align="center"><img src="docs/assets/shot-case.png" alt="案例页：6 篇文章归到 2 组实测来源，左右并排对照转述和出处" width="100%" /><br /><sub>案例页：6 篇文章归成 2 组来源，转述和原始出处并排，读数标亮</sub></p>

<p align="center"><img src="docs/assets/shot-check.png" alt="逐句核对：选一句话，对照出处的读数" width="100%" /><br /><sub>逐句核对：选一句话，对照出处里的读数</sub></p>

<p align="center"><img src="docs/assets/shot-eval.png" alt="评测页：开发集、基线与相似度门槛可拖动" width="100%" /><br /><sub>评测页：基线和本工具并排，门槛可以拖动试试</sub></p>

<br />

<a id="results"></a>
<img src="docs/assets/sec-results.png" alt="04 实测结果" width="100%" />

<img src="docs/assets/stats.png" alt="开发集 15/15，误合并 0，外部新题 1/3，逐句核对 11/13" width="100%" />

| 评测集 | 样本规模 | 本工具结果 | 基线 | 备注 |
| :--- | :--- | :--- | :--- | :--- |
| **开发集** | 3 个案例 · 30 个文档对 | 找回 **15/15**，误合并 **0**（F1 `1.000`） | 字符相似度 `3/15`（F1 `0.333`） | 人工整理，非盲测 |
| **外部新题** | 规则写完后新增 · 4 篇可判定 | 找回 **1/3**，误合并 **0** | — | 没带引用链接的转述漏掉了 |
| **公开网页新题复测** | 7 个主题 · 35 页 · 70 对 | 找回 **0/28**，误合并 **0/42** | 字符相似度 `1/28` | 这批样本没有来源类型和正文引用链接，工具没有输出任何同源组 |
| **逐句核对** | 13 道固定评审题 | 吻合 **11/13** | 字面匹配 `3/13` | 运行前固定期望判词 |

> [!NOTE]
> **边界**：样本很小，不能据此宣称对任意主题成立。公开网页新题复测的 0/28 说明，**没有引用链接时，工具选择不下结论，而不是猜**。没有用真实硬件重跑帖子里的实验；本工具判断的是引用与来源关系，不判断一份实测本身的真伪。

<br />

<a id="how"></a>
<img src="docs/assets/sec-how.png" alt="05 它是怎么判的" width="100%" />

<img src="docs/assets/pipeline.png" alt="链接归一、指纹抽取、约束归组、独立来源簇、核对与复算" width="100%" />

- **规则决定归组，模型只提示候选。** 读数、单位和条件的对齐必须可复核，不能让模型凭感觉下结论；离线训练的候选排序只提示“可能相关，请人工核对”。
- **没有证据就不合并。** 两份测试条件冲突时不并组，找不到引用关系的文章留在“没找到引用”。
- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + Framer Motion，打包成断网可开的单文件 `dist/index.html`。**核心算法与后端**（`claim_alignment.js`、`local_index.js`、`run.py`、`engine.py`）不调用任何大模型接口，结论确定、可复现。

<br />

<a id="start"></a>
<img src="docs/assets/sec-start.png" alt="06 快速开始" width="100%" />

```bash
python3 run.py          # 本地完整版，打开 http://127.0.0.1:8767（Python 3.9+，仅标准库）
npm install && npm run dev      # 前端源码热更新开发（Node 20+）
npm run build && npm start      # 知乎 AI Works 源码发布入口，可选配 OAuth 收藏导入
```

Mac 也可以双击 `打开参赛版.command`。公网静态托管直接用 `dist/index.html`，步骤见 [部署说明](dist/部署说明.md)。第一次打开有一条 30 秒导览，点右上角“30秒导览”可随时重开。

一键复核全部测试和评测：

```bash
python3 -m unittest test_trace                          # 归组与引擎测试
node --test test_claim_alignment.js test_local_index.js # 逐句核对与索引测试
node review_claims.cjs                                  # 13 道评审题复算
python3 engine.py                                       # 复算开发集指标
python3 challenge.py                                    # 复算外部新题指标
python3 public_source_eval.py                           # 复算公开网页新题复测
```

<br />

<a id="docs"></a>
<img src="docs/assets/sec-docs.png" alt="07 项目文档" width="100%" />

- **参赛资料**：[参赛交付](docs/参赛交付.md) · [产品说明计划书](docs/产品说明计划书.html) · [路演稿与问答](docs/路演稿与问答.md) · [提交清单](docs/提交清单.md)
- **复核报告**：[同源复核模型对照](docs/同源复核模型对照.md) · [独立复核与联网验收](docs/独立复核与联网验收.md)
- **赛事入口**：[知乎黑客松 S3 官网](https://hackathon-s3.event.zhihu.com/)
- **README 配图**：由 `docs/readme_art.py` 生成，界面截图来自真实页面。

---

## 实现细节

点开看，不展开不影响使用。

<details>
<summary><b>1. 证据归组四条核心规则</b></summary>

1. **统一链接身份**：把知乎文章、回答以及部分移动端 URL 归一成同一键，去掉追踪参数。显式引用保留方向，互相引用不等于有可判定的起点。
2. **区分指纹与主题**：显卡型号只给低权重；测试提问、带单位的内存与生成速度更有辨识度。分别看系统内存与显存，桌面卡和 Laptop 卡不是一个实验。文字相似不能覆盖已知硬件或模型冲突。
3. **约束归组**：引用边先于指纹边；多目标的文档不强制归给一组。并组前检查组间是否有不兼容的自述记录，避免由一篇桥接文把两个来源硬并成一个。没有自述源头的证据组不计为测试来源。
4. **可复核**：每条边提供依据和原文链接。保留“原始记录”与“真伪核验”的区别，不宣称知道全网首发时间，不把 37 GB 系统内存说成 37 GB 显存。

</details>

<details>
<summary><b>2. 数据集与公开网页新题复测细节</b></summary>

- `data/cases.json` 是从公开页面人工提取的短摘要、链接和条件（未收录原文全文）；无 URL 的点名引述由人工核对后映射到原页并在界面标明依据。
- `data/labels.json` 是评估用人工标签，归组时不读取。内置 **4 个案例、21 篇材料**，前三个案例组成开发集（30 个已标注文档对，同源与非同源各 15 对）。
- **2026-12-02 公开网页复测**：可运行 `python3 public_source_eval.py` 重算，复测原始链接和人工分组在 [data/public_source_eval.tsv](data/public_source_eval.tsv)。规则冻结后先定分组，再给在线归组逻辑输入标题、中文短摘和页面网址。样本未附来源类型及正文引用链接，配对只在同一主题内计算；由于没有输出任何同源组，查准率无可计算的分母。

</details>

<details>
<summary><b>3. 离线模型候选层对照（不调用大模型接口）</b></summary>

关键词只能找“内容像”的文章，候选排序还会比较不同写法的模型编号、单位、数值与构建版本。使用按主题和类别平衡的 L2 正则逻辑回归训练特征权重，输入仅是标题和整理后的短摘录（不输入链接、种类标签、手工指纹或答案）。V2 按主题隔开 85 个训练对、23 个校准对和 20 个留出对，可运行 `python3 train_ranker.py` 与 `python3 audit_ranker.py` 重训并复核。

| 对照场景 | 找回同源对 | 误报 | 解释 |
| :--- | ---: | ---: | :--- |
| V1 原留出集 · 词面 | 10/14 | 5 | 3 个主题；V2 开发阶段已看过 |
| V1 原留出集 · 模型 | 12/14 | 12 | 同卡同模型不同构建时容易误报 |
| V2 留出集 · 词面 | 4/6 | 1 | 与 V2 同输入和校准目标 |
| V2 留出集 · 模型 | 6/6 | 7 | 7 个误报都在 Gemma 性能与准确率交叉场景 |
| V2 同题回放 · 加指标口径检查 | 6/6 | 0 | 看过错误再修规则，**不算盲测** |
| 两个新主题复核 · 词面 | 6/6 | 1 | 12 对，未参与训练和校准 |
| 两个新主题复核 · 模型＋指标检查 | 6/6 | 4 | 同系列硬件、不同推理运行时仍误报，未优于词面基线 |

模型仅负责在文章详情里提示「可能相关，请人工核对」的候选；实测来源数量完全由证据归组规则决定。

</details>

<details>
<summary><b>4. 导入与知乎开放能力</b></summary>

- **本地导入**：支持导入公开标题、HTTPS 链接、摘录和材料类型，本地提取硬件、模型、内存、速度等指纹；不自动抓取原站、不上传本地输入。
- **知乎只读搜索**：服务器配置 `ZHIHU_ACCESS_SECRET` 后可直连知乎官方搜索（Mac 本机也支持已登录的官方 `zhihu-cli`）；未配置凭证时明确回退至中文维基百科或本地资料库。[知乎站内搜索官方文档](https://developer.zhihu.com/docs?key=zhihu_search)

</details>

---

## 📄 开源许可

本项目原创代码采用 [MIT 许可证](LICENSE)。沿用的界面源码及声明见 [第三方许可](docs/interface-licenses.txt)，字体按 [Google Sans OFL](assets/Google-Sans-OFL.txt) 和 [Noto Sans SC OFL](assets/Noto-Sans-SC-OFL.txt) 许可分发。案例中的外部文章和链接均保留原始来源归属。
