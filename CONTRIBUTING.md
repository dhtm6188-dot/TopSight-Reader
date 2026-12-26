# Contributing to TopSight Reader · 参与贡献

[English README](README.md) · [简体中文](README.zh-CN.md)

## Reporting issues and contributing changes

Report a bug with a minimal synthetic example. Identify whether the issue affects opening a document, annotations, AI or export. Keep private documents, credentials and personal data out of issues and pull requests.

Contributors retain copyright. Explain what changed, how you tested it and where any third-party material came from. Obtain permission from your employer or other rights holders if necessary.

The community receives contributions under [AGPL-3.0-only](LICENSE). Before merging contributions into the dual-licensed code, maintainers must separately obtain and record written authorization from the relevant rights holders to sublicense their contributions under proprietary commercial terms. Filing a pull request or checking a box alone does not grant those rights. Independently licensed third-party components are reviewed separately.

## Local checks · 本地检查

Follow the [setup instructions](README.md#run-locally). Install Node.js and Playwright, then start the local app. Tests use generated documents and simulated API replies.

按[中文说明](README.zh-CN.md)构建浏览器依赖，安装 Node.js 和 Playwright，启动本机版。自动化测试使用合成文档和模拟接口。

```sh
node tests/languages.cjs
node tests/reader.cjs
node tests/reading.cjs
node tests/model.cjs
python3 tests/subpath.py
```

## 报告问题

请用能复现问题的最短示例，标明错误出现在预览、图片转写还是 Word 导出。请勿上传未公开论文、真实用户截图、API 密钥或含有个人信息的文件。[商业授权咨询](COMMERCIAL.md)请通过邮件联系。

## 提交代码或文档

TopSight Reader 提供 [AGPL-3.0-only](LICENSE) 和[单独的商业授权](COMMERCIAL.md)。提交者保留自己的版权。为了让项目能够继续提供两种授权，合并前需要确认每位贡献者有权提交相关内容，并已就其贡献明确授予项目权利人相应的商业再许可权。

1. 请说明改动、验证方法和第三方素材来源。如代码属于雇主或其他权利人，请先取得必要授权。
2. 提交的修改按 AGPL-3.0-only 供社区使用。商业再许可需要另行书面确认。仅提交 PR 或勾选清单不会自动授予这一权利。
3. 维护者在合并前核对授权范围并保留书面记录。未确认商业再许可权的贡献暂不合入双授权代码。独立第三方组件按原许可单独评估和标注。
