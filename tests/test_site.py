"""Check GitHub Pages project-relative links, assets, and fragment targets."""
from html.parser import HTMLParser
from pathlib import Path
import unittest
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.ids = []
        self.urls = []
        self.feed(path.read_text(encoding="utf-8"))

    def handle_starttag(self, tag, attributes):
        for key, value in attributes:
            if key == "id":
                self.ids.append(value)
            if key in {"href", "src"}:
                self.urls.append(value)


class PagesTest(unittest.TestCase):
    def test_internal_navigation_and_assets(self):
        pages = {p: Page(p) for p in ROOT.glob("*.html")}
        self.assertIn(ROOT / "index.html", pages)
        self.assertIn(ROOT / "guida.html", pages)
        for path, page in pages.items():
            self.assertEqual(len(page.ids), len(set(page.ids)), path)
            for url in page.urls:
                with self.subTest(page=path.name, url=url):
                    ref = urlsplit(url)
                    if ref.scheme or ref.netloc:
                        continue
                    self.assertFalse(ref.path.startswith("/"), "Breaks project-site prefix")
                    target = (path.parent / unquote(ref.path)).resolve() if ref.path else path
                    self.assertTrue(target.is_relative_to(ROOT) and target.is_file(), target)
                    if target in pages and ref.fragment:
                        self.assertIn(unquote(ref.fragment), pages[target].ids)


if __name__ == "__main__":
    unittest.main()
