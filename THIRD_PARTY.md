# Third-party notices · 第三方声明

The project's AGPL and any separate commercial offer cover only material the licensors can license. Each dependency keeps its own terms. The browser build and offline bundle include upstream notices under `web/vendor/`. Static deployments serve the same files under `vendor/`. The source tree records the upstream versions and verified digests in [tools/assets.py](tools/assets.py).

开源及单独商业授权仅覆盖权利人有权授权的部分。下列依赖保留上游许可。本机包和网页版均随附相应声明。系统字体由用户设备提供。

| Component | Version | Terms and use |
| --- | --- | --- |
| [PDF.js](https://github.com/mozilla/pdf.js) | 6.1.200 | Apache-2.0. PDF rendering and adapted text-layer styles. See the package LICENSE and the separate files in cmaps, iccs, standard_fonts and wasm. |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | 1.17.1 | MIT. Sample PDF generation and annotation export. See pdf-lib/LICENSE.md. |
| [Marked](https://github.com/markedjs/marked) | 18.4.4 | MIT. Tokenizing assistant Markdown. See marked/LICENSE. |
| [KaTeX](https://github.com/KaTeX/KaTeX) | 0.19.2 | MIT. Preview, MathML and copy support. Includes the distribution fonts and katex/LICENSE. |
| [MathJax](https://github.com/mathjax/MathJax) | 3.2.2 | Apache-2.0. SVG equation rendering. See mathjax/LICENSE. |
| [Math2Word](https://github.com/dhtm6188-dot/Math2Word/blob/ee50e97b333425ec10bb79a3475b038390d03438/pages/word.js) | ee50e97 | [AGPL-3.0-only](LICENSE). The browser Word exporter was adapted to an ES module with localized error handling in [web/word.js](web/word.js). Copyright © 2026 Math2Word contributors. |

[LibreOffice](https://www.libreoffice.org/) is installed separately for optional local Office import. The demo uses synthetic quiz scores, a scripted conversation and an original soundtrack. ChatGPT Atlas is credited as inspiration. The project does not represent OpenAI.

文献阅读台的界面、导航、选区与批注逻辑由顶见阅读台适配。Word 导出模块来自 Math2Word，保留其版权与许可。可选的 LibreOffice 由用户另行安装。演示采用模拟数据、预写问答和原创配乐。项目名称与标志不授予第三方冒充官方服务的权利。
