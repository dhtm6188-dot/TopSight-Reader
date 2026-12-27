"""Install allowlisted, pinned PDF browser assets into web/vendor."""
from pathlib import Path
import base64, hashlib, io, tarfile, urllib.request, time

ROOT = Path(__file__).resolve().parents[1] / "web" / "vendor"
PACKAGES = [
    ("marked", "18.4.4", "ckL5Z3LCJOwBqkBvc8CyXeLTQEuudO3UPs7aqAt//ffRQX8vsX/T5aIHmyl4ppMXUwQbZCRzGCQVtlYRgPbGkA=="),
    ("pdfjs-dist", "6.1.200", "o8MolyzirkkLrcdsae/HEOiIcXWI7DS5zGpvqW8xTC2YUsW30rltFw2bDGvw/fskUdEMrQm2br68jzDS5BH2vw=="),
    ("pdf-lib", "1.17.1", "V/mpyJAoTsN4cnP31vc0wfNA1+p20evqqnap0KLoRUN0Yk/p3wN52DOEsL4oBFcLdb76hlpKPtzJIgo67j/XLw=="),
    ("katex", "0.19.2", "4r4PIvWU9ocypqm5oshBhZlpaXLcZe0Xij7w8bdryFC0XPpa2iBt6RrojtnrcpeWMQeMKTjscLRzsMnj6LMl3g=="),
    ("mathjax", "3.2.2", "Bt+SSVU8eBG27zChVewOicYs7Xsdt40qm4+UpHyX7k0/O9NliPc+x77k1/FEsPsjKPZGJvtRZM1vO+geW0OhGw=="),
]
def fetch(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=50) as response:
                return response.read()
        except (OSError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def install(root=ROOT):
    for name, version, digest in PACKAGES:
        url = f"https://registry.npmjs.org/{name}/-/{name}-{version}.tgz"
        data = fetch(url)
        if hashlib.sha512(data).digest() != base64.b64decode(digest):
            raise ValueError(f"Unexpected tarball for {name}")
        with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as archive:
            for item in archive:
                rel = item.name.removeprefix("package/")
                if not item.isfile() or ".." in Path(rel).parts or Path(rel).is_absolute():
                    continue
                if not (rel.startswith(("dist/fonts/", "cmaps/", "standard_fonts/", "wasm/", "iccs/", "LICENSE", "NOTICE")) or
                        rel in {"lib/marked.esm.js","dist/katex.min.css","dist/katex.min.js","dist/contrib/copy-tex.min.js",
                                "es5/tex-svg-full.js","dist/pdf-lib.min.js", "build/pdf.min.mjs", "build/pdf.worker.min.mjs"}):
                    continue
                path = root / name / rel
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(archive.extractfile(item).read())
        print(name, version, "ready")


if __name__ == "__main__":
    install()
