import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, build, metadata


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        shutil.copytree(ROOT / "web", self.root / "web")
        shutil.copyfile(ROOT / "tool.json", self.root / "tool.json")
        shutil.copyfile(ROOT / "README.md", self.root / "README.md")

    def edit(self, **changes):
        tool = json.loads((self.root / "tool.json").read_text())
        tool.update(changes)
        (self.root / "tool.json").write_text(json.dumps(tool))

    def test_build_is_scoped_to_web_and_escapes_metadata(self):
        (self.root / "private.txt").write_text("must not publish")
        self.edit(title='<img src=x onerror="bad()">')
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        self.assertIn('&lt;img', page)
        self.assertNotIn('<img src=x', page)
        self.assertNotIn('{{', page)
        self.assertIn('href="./style.css"', page)
        self.assertFalse((self.root / "dist/private.txt").exists())
        self.assertTrue((self.root / "dist/.nojekyll").exists())

    def test_three_detectors_use_the_same_clock_and_have_source_receipts(self):
        data = json.loads((ROOT/"web/data/GW170814.json").read_text())
        self.assertEqual(data["referenceGPS"],1186741861.5)
        self.assertEqual([r["site"] for r in data["traces"]],["H1","L1","V1"])
        for row in data["traces"]:
            self.assertEqual(len(row["trace"]),data["rate"])
            self.assertEqual(row["startOffset"],-.75)
            self.assertIn("GW170814/v3/",row["source"])
            self.assertRegex(row["sha256"],r"^[a-f0-9]{64}$")
            self.assertGreater(max(row["trace"]),1)

    def test_published_figure_preserves_separate_sample_times_and_scale(self):
        data = json.loads((ROOT/'web/data/figure-one.json').read_text())
        self.assertEqual(set(data), {'observed','waveform','residual'})
        self.assertNotEqual(data['observed']['start'],data['waveform']['start'])
        for key, row in data.items():
            self.assertTrue(row['source'].endswith('fig1-'+key+'-H.txt'))
            self.assertRegex(row['sha256'],r'^[a-f0-9]{64}$')
            self.assertEqual(row['rate'],4096)
            self.assertAlmostEqual(row['start']+len(row['samples'])/4096,.46,places=3)
        self.assertLess(max(map(abs,data['residual']['samples'])),.55)
        self.assertGreater(max(map(abs,data['observed']['samples'])),1)

    def test_url_matches_tool_id(self):
        self.edit(url="/different/")
        with self.assertRaises(ValueError): metadata(self.root)

    def test_requires_a_source_sentence_and_a_guide_note(self):
        (self.root / "README.md").write_text("# A tool")
        with self.assertRaisesRegex(ValueError, "README note"):
            metadata(self.root)
        self.edit(data_info={"mode": "local", "detail": ""})
        with self.assertRaisesRegex(ValueError, "homepage card"):
            metadata(self.root)

    def test_browser_access_is_explicit(self):
        self.edit(access="install")
        with self.assertRaisesRegex(ValueError, "immediately usable"):
            metadata(self.root)

    def test_failed_build_keeps_existing_output(self):
        build(self.root)
        existing = (self.root / "dist/index.html").read_bytes()
        self.edit(source="javascript:bad()")
        with self.assertRaises(ValueError): build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_bytes(), existing)


if __name__ == "__main__": unittest.main()
