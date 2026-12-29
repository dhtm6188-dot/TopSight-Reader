# TopSight Reader · 顶见文献阅读台

**[在线阅读](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=zh)** · **[直接体验示例](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=zh&demo=1)** · [English](README.md) · **简体中文** · [AGPL-3.0-only](LICENSE) · [商业授权](COMMERCIAL.md) · [参与贡献](CONTRIBUTING.md)

做这个阅读台的灵感，来自我上课时很喜欢用的 [ChatGPT Atlas 浏览器](https://openai.com/index/introducing-chatgpt-atlas/)。我习惯把 PDF 论文或 PPT 课件放在左边，右边开着 ChatGPT。老师讲到一个推导，有一步我没跟上，就可以看着那行公式，直接在右边问。弄明白以后，眼前还是刚才那一页，接着听课就好。

我想把这种阅读方式留下来，也想让大家能用自己的文献库、自己选择的模型。于是有了 **TopSight Reader**。左边读原文，右边随时问。看论文、写批注和导出标注 PDF 都不需要注册或配置 API。

本项目独立开发，与 OpenAI 无隶属关系。

[![中文版短片预览，从课件里的表格到两组成绩的分布](docs/demo-zh.webp)](docs/demo-zh.mp4)

[原尺寸动图 · 1920 × 1080](https://raw.githubusercontent.com/dhtm6188-dot/TopSight-Reader/main/docs/demo-zh.webp) · [27 秒有声完整版](docs/demo-zh.mp4) · [轻量 GIF](https://raw.githubusercontent.com/dhtm6188-dot/TopSight-Reader/main/docs/demo-zh.gif)

片中的动态分布图为演示动画。点击阅读台的「示例论文」可以在原文旁查看预写问答。

## 不用密钥，先读一篇

1. 打开[中文网页版](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=zh)，点顶栏的 **示例论文**。图 1 里，两组学生的平均分都是 6 分。只看平均分，会漏掉什么？
2. 对照右侧两组成绩的分布范围。点 **能据此判断词汇表提高了成绩吗？**，左侧会跳到第 2 页，方便核对研究设计。
3. 划选提到每组只有 5 名学生的句子，点 **写批注**，记下自己还需要什么证据才能作出因果判断。

示例论文使用模拟数据，两轮问答都是预先写好的，不会请求模型。配置自己的 API 后，关闭示例问答就能自由提问。

| 回到原文核对证据 | 写下自己的理解 |
| --- | --- |
| [![追问因果关系，跳转至第 2 页](docs/follow-zh.png)](docs/follow-zh.png) | [![选区旁的中文批注](docs/notes-zh.png)](docs/notes-zh.png) |

首次打开默认英文，右上角可随时切换 **中文** 和 **English**。浏览器会记住选择。切换界面语言会保留原文、输入草稿、笔记和已有回答。可以在 **API 设置** 中单独指定 **翻译目标语言**，例如保留英文界面，把论文译成中文。

## 开始阅读

[网页版](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=zh)无需安装或账号即可打开 PDF。此账号下的 GitHub Pages 项目共享网站来源。处理未发表论文或输入个人 API 密钥，建议使用本机版。

[下载本机体验版](https://github.com/dhtm6188-dot/TopSight-Reader/releases/latest)。体验包附带浏览器运行资源，解压后保留整个目录。在 macOS 上双击「打开阅读台.command」，或在项目根目录运行以下命令。需要 Python 3.10 或更新版本、近期桌面 Chrome。关闭终端或按 Ctrl+C 停止本机服务。

```sh
python3 serve.py
```

从源码检出且没有 web/vendor 目录时，先执行一次 `python3 tools/assets.py` 下载并校验固定版本依赖。本机版的普通 PDF 阅读可断开外网使用。打开 [本机阅读台](http://127.0.0.1:18746/)，点「示例论文」试读自制的两页模拟材料。

- 拖入 PDF，连续滚动或点页码跳转。拖动中间分隔条调整比例，双击复位。
- 划选一段文字或跨页划选。可直接提问、高亮、写批注或插入书签。按 ⌘/Ctrl + Z 撤销。全文搜索仅针对已有文字层。
- 右侧查看伴读、导读、翻译、公式和批注。点「公式」可粘贴 LaTeX，在本机预览和导出可编辑 Word 公式，无需 AI。预览支持的语法和 Word 转换能力有所差异。
- 「导出批注 PDF」生成带原生标注的副本。翻译、公式和导读可分别导出 Word。注释显示方式取决于 PDF 阅读器。
- 在「本地文献库」切换文献、恢复历史、逐篇下载备份或移除。小屏顶栏可以左右滑动。
- 本机版可用 LibreOffice 将 DOC、DOCX、PPT、PPTX 转成 PDF，转换材料在临时目录中处理，文献库保留转换后的 PDF。需要系统能找到 soffice，可设置环境变量 READER_SOFFICE 指向可执行文件。建议只转换可信文件，保留原件。静态托管版请先自行转为 PDF。

### 试读导读和实时划译

首次访问默认使用英文，点右上角「中文」切换，浏览器会记住选择。打开[示例论文](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=zh&demo=1)，点「导读」和下方页码即可核对原文。示例导读预先写好，无需密钥。

自己的论文可在「API 设置」选择深度问答模型，检测「论文导读」并保存，点「导读 → 生成辅助导读」。阅读台从 PDF 文字层选取摘录，尽量过滤重复页眉和参考文献，优先覆盖方法、结果与局限。模型引用摘录编号，阅读台据此定位页码。页码仅供核对，请对照原文检查结论、单位和适用范围。扫描件请先做文字识别。已生成的导读可在末尾点「重新生成导读」，请求失败会保留原导读。

开启「实时划译」即可翻译选中的文字。考虑到图表、公式和单位可能出现错位或误译，暂时停用双语对照和仅译文视图。已保存的译文仍留在本地文库。

[查看带原文页码的示例导读](docs/guide-zh.png)

### 公式与回答排版

伴读区支持标题、列表、表格和 LaTeX 公式。选区含有无法识别的数学符号时，支持读图的当前模型可在你确认后接收选区裁图。划译遇到可能对应的指标缩写时，可先核对弹窗中的释义，再决定是否随选段发送。取消后仅发送文字。公式、单位和研究边界仍需核对原文。

### 在终端输入个人密钥

先停止已启动的本机版。在解压目录内，macOS 可双击 **Private Reader.command**，也可运行 `python3 serve.py --ask-key`（Windows 用 `py -3 serve.py --ask-key`）。选择百炼北京、OpenAI 或两者，在隐藏输入提示下填入单独限额的密钥，然后在阅读台保存设置。本机服务在内存里保管密钥，只发给对应服务商的固定 HTTPS 接口。服务运行期间页面仍可发起调用。清除配置或停止服务即可移除密钥，仅关闭标签页不会停止服务。

网页输入框中的密钥可被页面脚本读取。即使使用终端输入，云模型仍会收到你发送的论文材料。敏感文献建议使用本机模型。

## 自配模型

![API 设置](docs/settings-zh.png)

1. 在右上角点 **API 设置**，选服务商。接口地址和五项模型会自动填好。使用其他兼容 Chat Completions 的接口时，选「自定义接口」。
2. 使用上面的终端方式，或在输入框填写独立密钥，再选翻译目标语言。用本机 Ollama 可以免填密钥。英文论文需要中文译文时，选「简体中文」。
3. 单独检测需要的功能，或确认「全部检测」。每项发送一个自制短句或图片，最多 6 次请求，不读当前论文。服务商可能收费。点 **保存设置** 后开始使用。只阅读、写批注或粘贴 LaTeX 导出 Word，无需配置。

### 顶见推荐搭配

这是给开源版用户的公开建议。按自己账号已开通的模型选择。检测通过只代表当前样例符合预期，重要公式请对照原图。

| 用途 | [阿里云百炼·北京](https://help.aliyun.com/zh/model-studio/get-api-key) | [OpenAI](https://platform.openai.com/api-keys) | [本机 Ollama](https://docs.ollama.com/api/openai-chat-completions) |
| --- | --- | --- | --- |
| 快速问答 | [qwen-flash](https://help.aliyun.com/zh/model-studio/qwen-flash) | [gpt-5.4-mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | [qwen3-vl:4b](https://ollama.com/library/qwen3-vl:4b) |
| 深度问答、导读 | [qwen-plus](https://help.aliyun.com/zh/model-studio/qwen-plus) | [gpt-5.4](https://developers.openai.com/api/docs/models/gpt-5.4) | qwen3-vl:4b |
| 实时划译 | qwen-plus | gpt-5.4-mini | qwen3-vl:4b |
| 公式识别 | [qwen3-vl-plus](https://help.aliyun.com/zh/model-studio/qwen3-vl-plus) | gpt-5.4-mini | qwen3-vl:4b |
| 图表解读、扫描页 | qwen3-vl-plus | gpt-5.4-mini | qwen3-vl:4b |

**只用一家**就可以配置全部功能。希望混搭时，可以先选百炼，让千问处理文字与公式。展开 **分别设置公式与图表服务商**，把 **图表解读** 改为 OpenAI，填入该服务的密钥，单独检测图表后保存。公式也能独立指定。切换服务商会重设对应的模型和密钥。单独指定的接口接收相关图片和本次问题材料，不附带之前的对话轮次。请求失败不会切换到其他服务商。

**推荐依据**　用自制样本做小规模对照时，qwen3-vl-plus 保留了四道公式的数学结构，gpt-5.4-mini 读对了三张图表。针对 qwen-flash 出现术语偏差的两段计量材料，qwen-plus 复测后保留了关键含义。样本有限，读论文时仍要对照原文检查百分比与百分点、因果表述、图例归属和数学符号。

**中文阅读入门**建议先试百炼北京预设。其他地域请按[官方说明](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)填写同地域的接口与密钥。**不便外发的材料**建议在本机启动 Ollama，运行 `ollama pull qwen3-vl:4b`，再选「本机模型」。请先确认电脑能运行该模型。如果只有文字模型，请留空「公式识别」和「图表解读」。导读需要模型按指定格式返回 JSON 并引用摘录编号。检测失败时可更换深度问答模型重试。

| 功能 | 使用的模型与材料 |
|---|---|
| 普通问答、追问 | 快速或深度模式。提供当前文献选区、必要上下文和最近至多六轮问答。跨页问题可能先发送页码摘要，再读取模型选定的页。 |
| 图表提问、公式识别 | 框选图像或上传的公式截图。选择支持图像输入的视觉模型。无文字层的页面提问也可能发送页图。 |
| 实时划译 | 主动开启后，划选即发送待译内容。补充选区截图或指标释义前会请你确认。点击「保存到翻译」留存。 |
| 辅助导读 | 确认后发送最多 120 页中的文字摘录，合计不超过 30,000 字符。可按页码核对原文。 |

深度问答、实时划译留空时沿用快速模型。留空任一图片模型会停用对应任务。只发送有权分享的材料，实际费用取决于你的服务商。

**保护密钥**　私人密钥和未发表的论文建议用[本机版](https://github.com/dhtm6188-dot/TopSight-Reader/releases/latest)。网页直连要求服务商允许浏览器跨域访问。本机版由本机服务转发请求，选择云模型仍会把必要材料发送给该服务商。阅读台仅记住服务商预设和目标语言，网页输入框中的密钥、自定义地址与编辑过的模型名在刷新后需重填。切换主服务商会清空全部密钥输入框。单独指定的公式或图表接口仅在当前会话有效，除本机免密服务外，需另填对应密钥。不要在地址或公开 Issue 里粘贴密钥。可参考 [OpenAI 密钥安全建议](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety)。

## 存储与迁移

- IndexedDB 按文件内容摘要管理原文、进度、标注、书签、文内公式、导读、历史译文缓存及近期问答。文件改名不生成重复项。不同标签页发生冲突时暂停写入，先下载当前备份，避免覆盖。
- 「历史」最多保留十次修改前的标注、书签、公式和导读。移除整篇会同时移除这些历史。历史不会取代异地备份。
- 「备份与恢复」导出的 .tsreader 文件包含 PDF 和当前已保存的阅读状态，不含密钥、旧版本或临时截图。它未加密，请妥善保管。恢复时拒绝覆盖已有同文记录。可导入早期本机样机的 .tsreader 文件，不支持官网单独的阅读记录 JSON。未打开文档时创建的独立公式记录只存当前浏览器，请另行导出。
- 每份 PDF 上限 80 MiB。备份的状态部分上限 8 MiB。切换网站地址、端口或浏览器配置文件不会自动迁移资料。清除站点数据、隐私浏览或空间不足可能导致本地资料丢失。请定期下载备份，并在另一个浏览器配置中验证恢复。
- 本机 Python 服务仅监听回环地址。当前版本没有独立磁盘文献库、官网账号同步、托管额度、官网收纳箱及管理员后台。

## 开发与验收

执行 `python3 tools/assets.py` 后，可将 web 目录作为独立静态站点。页面和依赖均使用相对路径，适合部署在仓库子路径。建议使用专属来源隔离其他站点脚本和存储。不要把个人 PDF、备份、凭据或本地运行目录提交到公开仓库。

测试需 Node.js、Playwright 和 Chromium。可设置 CHROME 为已安装的浏览器路径。在本机服务启动后执行以下命令。测试仅用合成资料和模拟模型。

```sh
node tests/languages.cjs
node tests/reader.cjs
node tests/reading.cjs
node tests/model.cjs
node tests/setup.cjs
node tests/providers.cjs
python3 tests/subpath.py
```

## 开源与商业授权

Copyright © 2026 TopSight Reader contributors.

遵守 [GNU AGPL 第 3 版](LICENSE)即可免费用于个人或商业项目。分发时须遵守适用的声明和源码提供义务。修改程序并通过网络向用户提供交互服务时，按第 13 条向这些用户显著提供免费获取相应版本完整对应源码的途径。

需要其他授权条款时，可按[商业授权说明](COMMERCIAL.md)联系 **[dht6331@163.com](mailto:dht6331@163.com)**。闭源授权以双方另行签署的有效协议为准。[第三方组件](THIRD_PARTY.md)沿用各自许可。提交代码前请阅读[贡献说明](CONTRIBUTING.md)。
