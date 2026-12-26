# TopSight Reader

**[Try online](https://dhtm6188-dot.github.io/TopSight-Reader/)** · **[Interactive demo](https://dhtm6188-dot.github.io/TopSight-Reader/?lang=en&demo=1)** · **English** · [简体中文](README.zh-CN.md) · [AGPL-3.0-only](LICENSE) · [Commercial licensing](COMMERCIAL.md) · [Contributing](CONTRIBUTING.md)

I built TopSight Reader because of a small thing I loved about [ChatGPT Atlas](https://openai.com/index/introducing-chatgpt-atlas/). In class, I’d open a PDF paper or a PowerPoint deck in the browser, keep it on the left, and ask ChatGPT a question on the right. If I got stuck on a step in a derivation, I could ask about it while the equation was still in front of me. I could follow the lecture without losing my place.

I wanted to keep reading that way, with my own library and my choice of model. **TopSight Reader puts a paper or lecture slides beside a conversation about the page you’re reading.** You can read, highlight, write notes and export an annotated PDF without an account or API key.

This is an independent project, unaffiliated with OpenAI.

[![Preview of TopSight Reader comparing two sets of quiz scores](docs/demo-en.gif)](docs/demo-en.mp4)

[Watch the full 27-second film with sound](docs/demo-en.mp4). The animated score plot illustrates the example. Select **Demo** in the reader to explore the paper and its prewritten Q&A.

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

## Connect your model

Open **API settings**. Enter a Chat Completions compatible endpoint, your key and the exact model ID. Use the base URL ending in `/v1` or the full `/chat/completions` URL. A local model on localhost or 127.0.0.1 can run without a key if its server allows it. **Test connection** sends a short greeting to the quick model. Select **Save settings** to enable it.

[![English model and translation settings](docs/settings-en.png)](docs/settings-en.png)

| When you use | What may go to your endpoint |
| --- | --- |
| Chat or a follow-up | The question, relevant excerpts, and up to six recent exchanges from this paper. Questions about another page may use page summaries to locate evidence. |
| Figure questions or equation recognition | The selected image or an uploaded screenshot. A page image may be used when there is no readable text. |
| Live translation or bilingual reading | Selected passages as you highlight them, or batches of text as you read. Bilingual mode may prepare a nearby page. |
| Reading guide | After confirmation, up to about 30,000 characters sampled from the paper. Check the linked passages before relying on a claim. |

The in-depth model defaults to the quick model. Image tasks use the vision model if provided, otherwise the active model must support images. Provider fees may apply. Choose an endpoint you trust and only send material you have permission to share.

The local app forwards model requests through the loopback server. The static edition connects directly from your browser, so the endpoint must allow cross-origin requests. The key is held for the current page session and must be entered again after reloading. The browser stores model names and the endpoint. Keep credentials out of those fields.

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
python3 tests/subpath.py
```

## Licensing

Copyright © 2026 TopSight Reader contributors.

You can use the project under the [GNU AGPL version 3 only](LICENSE), including commercially, at no license fee. If you distribute covered software, follow the applicable notice, licensing and source requirements. If you modify the program and users interact with that version over a network, prominently offer those users free access to its complete Corresponding Source under section 13.

For terms that allow a covered integration to stay proprietary, [request a separate commercial agreement](COMMERCIAL.md). Contact **[dht6331@163.com](mailto:dht6331@163.com)**. The repository itself grants no proprietary license. [Third-party components](THIRD_PARTY.md) retain their own licenses.

See [Contributing](CONTRIBUTING.md) for tests and the contribution process.
