"""Publication checks using invented files only."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "build_site.py"
SPEC = importlib.util.spec_from_file_location("build_site", SCRIPT)
site = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(site)


class SiteBuildTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "website"
        self.output = self.root / "output"
        (self.source / "assets").mkdir(parents=True)
        (self.source / "index.html").write_text("<html>Library</html>")
        (self.source / "assets" / "site.css").write_text("body{color:black}")
        self.collection = self.source / "files" / "data-set-8"
        self.collection.mkdir(parents=True)

    def pdf(self, name="SYNTHETIC.pdf"):
        path = self.collection / name
        path.write_bytes(b"%PDF-1.4\n% invented fixture\n%%EOF\n")
        return path

    def test_empty_archive_has_no_sample_documents(self):
        result = site.build(self.source, self.output)
        self.assertEqual(result["files"], [])
        self.assertEqual(len(result["collections"]), 15)
        self.assertIn("No files published yet", (self.output / "all-files.html").read_text())

    def test_only_public_files_and_selected_metadata_are_emitted(self):
        pdf = self.pdf("Sample & test.pdf")
        pdf.with_suffix(".json").write_text(json.dumps({"title":"Example <script>text</script>", "description":"Invented description", "private_review":"CANARY_NOT_PUBLIC", "published":"2026-12-05"}))
        (self.source / "notes.md").write_text("CANARY_NOT_PUBLIC")
        (self.collection / "original.txt").write_text("CANARY_NOT_PUBLIC")
        result = site.build(self.source, self.output)
        self.assertEqual(len(result["files"]), 1)
        self.assertEqual(result["files"][0]["path"], "files/data-set-8/Sample%20%26%20test.pdf")
        self.assertEqual(result["collections"][7]["count"], 1)
        self.assertTrue((self.output / "files/data-set-8/Sample & test.pdf").exists())
        for path in self.output.rglob("*"):
            if path.is_file():
                self.assertNotIn(b"CANARY_NOT_PUBLIC", path.read_bytes())
        self.assertIn("&lt;script&gt;", (self.output / "all-files.html").read_text())
        self.assertFalse((self.output / "files/data-set-8/Sample & test.json").exists())

    def test_removed_publication_is_removed_on_rebuild(self):
        path = self.pdf()
        site.build(self.source, self.output)
        path.unlink()
        result = site.build(self.source, self.output)
        self.assertEqual(result["files"], [])
        self.assertFalse(any(self.output.rglob("*.pdf")))

    def test_reader_navigation_metadata_is_projected_without_internal_fields(self):
        path = self.pdf()
        path.with_suffix('.json').write_text(json.dumps({
            'pages': 3, 'original_pages': 2, 'notes_page': 3,
            'restored_pages': [2, 2], 'page_sizes': [[612,792],[792,612],[612,792]],
            'restorations': [{'page':2,'value':'Example institution','font_sizes':[9],'scope_id':'INTERNAL_CANARY'}]
        }))
        (self.source/'reader.html').write_text('<html>Reader</html>')
        result = site.build(self.source, self.output)
        file = result['files'][0]
        self.assertEqual(file['restored_pages'], [2])
        self.assertEqual(file['notes_page'], 3)
        self.assertEqual(file['restorations'], [{'page':2,'value':'Example institution'}])
        self.assertEqual(file['page_sizes'][1], [792,612])
        self.assertTrue((self.output/'reader.html').exists())
        self.assertNotIn('INTERNAL_CANARY', (self.output/'catalog.json').read_text())

    def test_mislabeled_file_fails_before_publication(self):
        self.pdf().write_text("not a PDF")
        with self.assertRaisesRegex(ValueError, "Not a PDF"):
            site.build(self.source, self.output)

    def test_external_file_symlink_not_published(self):
        target = self.root / "private.pdf"
        target.write_bytes(b"%PDF-private fixture")
        (self.collection / "linked.pdf").symlink_to(target)
        with self.assertRaisesRegex(ValueError, "regular files"):
            site.build(self.source, self.output)

    def test_unowned_output_is_preserved(self):
        self.output.mkdir()
        original = self.output / "user-work.txt"
        original.write_text("keep")
        with self.assertRaisesRegex(ValueError, "nonempty"):
            site.build(self.source, self.output)
        self.assertEqual(original.read_text(), "keep")


if __name__ == "__main__":
    unittest.main()
