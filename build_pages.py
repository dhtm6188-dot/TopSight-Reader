"""Build an isolated Pages artifact from an explicit list of public assets."""
import os
from pathlib import Path
import re
import shutil
import tempfile

from tools.assets import install

ROOT = Path(__file__).resolve().parent
SITE = ROOT / "site-build"
PUBLIC = (
    "index.html", "display.js", "controls.js", "language.js", "reader.js",
    "reply.js", "guide.js", "reader-navigation.js", "storage.js", "setups.js", "ai.js", "example.js", "word.js",
    "ui2.css", "reader.css", "bilingual.css", "local.css",
)
PROJECT = "https://github.com/dhtm6188-dot/TopSight-Reader"


def build():
    commit = os.getenv("GITHUB_SHA", "")
    with tempfile.TemporaryDirectory(dir=ROOT) as stage:
        static = Path(stage) / "site"
        static.mkdir()
        for name in PUBLIC:
            source = ROOT / "web" / name
            if source.is_symlink() or not source.is_file():
                raise ValueError(f"Invalid asset: {name}")
            text = source.read_text(encoding="utf-8")
            if name == "index.html" and re.fullmatch(r"[0-9a-f]{40}", commit):
                text = text.replace(f'href="{PROJECT}"', f'href="{PROJECT}/tree/{commit}"')
                text = text.replace("<head>", f'<head>\n<meta name="source-revision" content="{commit}">')
            (static / name).write_text(text, encoding="utf-8")
        install(static / "vendor")
        shutil.copyfile(ROOT / "LICENSE", static / "LICENSE.txt")
        shutil.copyfile(ROOT / "THIRD_PARTY.md", static / "THIRD_PARTY.txt")
        if SITE.exists():
            if SITE.is_symlink() or not (SITE / "index.html").is_file():
                raise ValueError("Unexpected output directory")
            SITE.rename(Path(stage) / "previous")
        static.rename(SITE)


if __name__ == "__main__":
    build()
