# TopSight Reader

**[Try online](https://dhtm6188-dot.github.io/TopSight-Reader/)** · **[Interactive demo](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=en&demo=1)** · **English** · [简体中文](README.zh-CN.md) · [AGPL-3.0-only](LICENSE) · [Commercial licensing](COMMERCIAL.md) · [Contributing](CONTRIBUTING.md)

I built TopSight Reader because of a small thing I loved about [ChatGPT Atlas](https://openai.com/index/introducing-chatgpt-atlas/). In class, I’d open a PDF paper or a PowerPoint deck in the browser, keep it on the left, and ask ChatGPT a question on the right. If I got stuck on a step in a derivation, I could ask about it while the equation was still in front of me. I could follow the lecture without losing my place.

I wanted to keep reading that way, with my own library and my choice of model. **TopSight Reader puts a paper or lecture slides beside a conversation about the page you’re reading.** You can read, highlight, write notes and export an annotated PDF without an account or API key.

This is an independent project, unaffiliated with OpenAI.

[![Preview of TopSight Reader comparing two sets of quiz scores](docs/demo-en.webp)](docs/demo-en.mp4)

[Full-size animation · 1920 × 1080](https://raw.githubusercontent.com/dhtm6188-dot/TopSight-Reader/main/docs/demo-en.webp) · [Full 27-second film with sound](docs/demo-en.mp4) · [Smaller GIF](https://raw.githubusercontent.com/dhtm6188-dot/TopSight-Reader/main/docs/demo-en.gif)

The animated score plot illustrates the example. Select **Demo** in the reader to explore the paper and its prewritten Q&A.

## Try it without a key

Open the [browser edition](https://dhtm6188-dot.github.io/TopSight-Reader/) to read a PDF or [start the sample conversation](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=en&demo=1). No installation or account is required. For private files and personal API keys, use the [local edition](https://github.com/dhtm6188-dot/TopSight-Reader/releases/latest).

1. Open the reader and select **Demo**. The two groups in Figure 1 have the same mean score. What does that number hide?
2. Compare the ranges in the right pane. Select **Did the glossary help students score better?** to jump to the study design on page 2.
3. Select the sentence about the five students in each group, click **Add note**, and write down what you would need to know before drawing a causal conclusion.

The two-page paper uses simulated data. The demo answers are written examples and make no model requests. Close the sample conversation to ask your own question after configuring an API.

| Check the evidence | Keep your own note |
| --- | --- |
| [![The second page and a follow-up about causality](docs/follow-en.png)](docs/follow-en.png) | [![A saved note beside the selected passage](docs/notes-en.png)](docs/notes-en.png) |

The interface opens in English. Select **中文** in the upper right for Simplified Chinese or **English** to switch back. The browser remembers your choice. Changing the interface leaves your source, drafts, notes and existing answers intact. Set **Translate into** separately in **API settings** to read an English paper with Chinese translations or vice versa.

## Run locally

Use Python 3.10 or later and a recent desktop version of Chrome. In the [bundled release](https://github.com/dhtm6188-dot/TopSight-Reader/releases/latest), extract the entire folder and double-click **Open Reader.command** on macOS, or run the second command below. When starting from a source checkout, run both commands from the project folder.

```sh
python3 tools/assets.py
python3 serve.py
```

On Windows, use `py -3` in place of `python3`. The first command downloads and verifies the browser dependencies once. The second starts the loopback server and opens [TopSight Reader](http://127.0.0.1:18746/). Press Ctrl+C in the terminal to stop it. Once installed, PDF reading, notes, search and exports work offline.

- **Read a paper.** Drop a PDF onto the reader. Drag the divider to resize the panes, double-click it to reset, or click the page number to jump. Search requires a text layer. Select text across pages to highlight, annotate or bookmark it.
- **Bring lecture slides.** The local app converts Word and PowerPoint files to PDF using LibreOffice. Install it separately and put `soffice` on your PATH or set `READER_SOFFICE` to its executable. Open only trusted files. Keep the original slides, since the library stores the converted PDF. On a static site, export slides to PDF first.
- **Take your work with you.** Export an annotated PDF, or export a guide, translations or equations to Word. **Equations → Paste LaTeX** works locally. Supported equations remain editable in Word. Check complex notation against the original.

### Check the reading guide

English is the default on first visit. Choose **中文** to switch languages. The browser remembers your choice. Open the [sample](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=en&demo=1), click **Guide**, then follow a page link. The sample guide works without a key.

For your own paper, choose an In-depth model in **API settings**, test **Reading guide**, save, then select **Guide → Create guide**. The reader samples the PDF text layer, filters recurring headers and reference sections, and favors methods, findings and limitations. It asks the model to cite excerpt IDs. A page link opens the original passage. A link does not establish that the claim is true. Check the source, units and scope, especially for tables. Scans need OCR first. Choose **Regenerate guide** at the bottom to update a saved guide. A failed request keeps your previous guide.

**Live translation** translates selected passages. Automatic bilingual and translation-only views are paused because tables, equations and units can lose their meaning. Previously saved translations remain in your local library.

[View a sample guide with page links](docs/guide-en.png)

### Equations in replies

Headings, lists, tables and LaTeX are typeset in the reading pane. If the selection contains damaged math glyphs, an image-capable model can receive a cropped selection **only after confirmation**. When a rate abbreviation matches a nearby definition, the dialog shows the proposed wording before sending it with a translation. Decline to send the selected text alone. Check mathematical notation and units against the source.

### Keep personal keys outside the page

Stop any running local reader first. In the extracted bundle, double-click **Private Reader.command** on macOS or run `python3 serve.py --ask-key` (`py -3 serve.py --ask-key` on Windows). Pick Qwen Beijing, OpenAI or both, enter a dedicated limited key at the hidden prompt, then save API settings. The local server holds it in memory and only uses it for that provider’s fixed HTTPS endpoint. The page can request work while the server runs. Clear settings or stop the server to remove it. Closing the tab alone leaves the server running.

A key pasted into a browser field is accessible to page scripts. A cloud model still receives the material you send, even with terminal entry. Use a local model for sensitive documents.

## Connect your model

1. Open **API settings** and choose a provider. The endpoint and five model roles are filled in. Choose **Custom API** for a different Chat Completions endpoint.
2. Use the terminal setup above or enter a dedicated key in the form, then select **Translate into**. Ollama on your computer can run without a key. For English papers, choose Simplified Chinese if you want a Chinese translation.
3. Test one feature or confirm **Test all**. Each enabled check sends one synthetic question or image, up to six requests, which your provider may bill. Tests never use the open paper. **Save settings** enables the configuration. Reading, local notes and LaTeX export need no model.

### TopSight picks

These public presets are starting points for your own account. Access depends on your provider and region. A passing check verifies one example only. Review mathematical notation against the original.

| Task | [Qwen · Beijing](https://help.aliyun.com/zh/model-studio/get-api-key) | [OpenAI](https://platform.openai.com/api-keys) | [Local Ollama](https://docs.ollama.com/api/openai-chat-completions) |
| --- | --- | --- | --- |
| Quick chat | [qwen-flash](https://help.aliyun.com/zh/model-studio/qwen-flash) | [gpt-5.4-mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | [qwen3-vl:4b](https://ollama.com/library/qwen3-vl:4b) |
| In-depth chat and guide | [qwen-plus](https://help.aliyun.com/zh/model-studio/qwen-plus) | [gpt-5.4](https://developers.openai.com/api/docs/models/gpt-5.4) | qwen3-vl:4b |
| Live translation | qwen-plus | gpt-5.4-mini | qwen3-vl:4b |
| Equation OCR | [qwen3-vl-plus](https://help.aliyun.com/zh/model-studio/qwen3-vl-plus) | gpt-5.4-mini | qwen3-vl:4b |
| Chart reading and scans | qwen3-vl-plus | gpt-5.4-mini | qwen3-vl:4b |

**One provider** is enough for all five roles. For a mixed setup, choose Qwen for text and equations, expand **Separate providers for equations and charts**, and set **Chart reading** to OpenAI. Enter a separate key for that connection, test the chart row, and save. You can also override Equation OCR independently. Changing a provider resets the affected model and key. Each override sends its image and related material to the selected endpoint without previous chat turns. A failed request does not fall back to a different provider.

**Why these picks?** In a small trial with synthetic examples, qwen3-vl-plus preserved four equation structures, while gpt-5.4-mini read three charts correctly. We chose qwen-plus for translation after two econometrics passages highlighted errors with qwen-flash. Check percent versus percentage points, causal claims, series labels and mathematical symbols in your own documents. These examples do not establish an accuracy rate.

For a first local setup, start Ollama and run `ollama pull qwen3-vl:4b`. If you only have a text model, leave **Equation OCR** and **Chart reading** empty. Images will stay on the device. **Reading guide** checks structured output and excerpt IDs. If it fails, retest with a different In-depth model. Use the [regional Qwen endpoint](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope) for accounts outside Beijing.

[![English model and translation settings](docs/settings-en.png)](docs/settings-en.png)

| When you use | What may go to your endpoint |
| --- | --- |
| Chat or a follow-up | The question, relevant excerpts, and up to six recent exchanges from this paper. Questions about another page may use page summaries to locate evidence. |
| Figure questions or equation recognition | The selected image or an uploaded screenshot. A page image may be used when there is no readable text. |
| Live translation | Selected text when live translation is on. A crop or a nearby rate definition requires confirmation. |
| Reading guide | After confirmation, up to 30,000 characters from at most 120 sampled pages. Check the linked passages before relying on a claim. |

Blank in-depth and live translation fields use the quick model. Clearing either image model disables that task. The reader forwards data to your chosen service only for features you enable. Only share material you have permission to send.

**Protect your key.** Prefer the [local edition](https://github.com/dhtm6188-dot/TopSight-Reader/releases/latest) for private documents and personal keys. The static page connects directly to the provider, which must allow browser requests. The local edition relays requests through the loopback server. The reader only remembers the provider preset and translation language across reloads. Keys typed into the page, custom endpoints and edited model IDs reset on reload. Changing the main provider clears all key fields. Image overrides are session-only and require their own keys unless they use a local keyless endpoint. Never put a key in a URL or issue report. See [OpenAI key safety](https://help.openai.com/en/articles/5112595-best-practices-for-api-key-safety).

## Protect your library

PDF copies, reading positions, notes, bookmarks, recent conversations and saved results live in this browser’s IndexedDB. Keep using the same browser profile and site address. Clearing site data, private browsing, storage pressure or a different origin can make the library unavailable.

- Use **Backups** to download an unencrypted `.tsreader` file for each paper. It includes the PDF and current saved state, excluding credentials, older revisions and temporary images. Test the import in a fresh browser profile before deleting the original data. Import will not overwrite the same paper.
- **Versions** keeps up to ten previous edits to notes, equations, bookmarks and the guide. Removing a paper also removes its local versions. Separate equations saved without a paper need their own Word export.
- PDF size is limited to 80 MiB. The saved-state part of a backup is limited to 8 MiB. There is no automatic account or cloud sync.

## Development

After building the assets, serve only `web/` for a static deployment. The public demo uses the same GitHub Pages origin as other projects by this account. Browser storage is isolated by origin, not project path. For private deployments, use a dedicated origin and keep private files outside the web folder. The local server binds to 127.0.0.1. The test suite uses synthetic documents and mock responses. With the app running, install Node.js, Playwright and Chromium, or set `CHROME` to your browser executable.

```sh
node tests/languages.cjs
node tests/reader.cjs
node tests/reading.cjs
node tests/model.cjs
node tests/setup.cjs
node tests/providers.cjs
python3 tests/subpath.py
```

## Licensing

Copyright © 2026 TopSight Reader contributors.

You can use the project under the [GNU AGPL version 3 only](LICENSE), including commercially, at no license fee. If you distribute covered software, follow the applicable notice, licensing and source requirements. If you modify the program and users interact with that version over a network, prominently offer those users free access to its complete Corresponding Source under section 13.

For terms that allow a covered integration to stay proprietary, [request a separate commercial agreement](COMMERCIAL.md). Contact **[dht6331@163.com](mailto:dht6331@163.com)**. The repository itself grants no proprietary license. [Third-party components](THIRD_PARTY.md) retain their own licenses.

See [Contributing](CONTRIBUTING.md) for tests and the contribution process.
