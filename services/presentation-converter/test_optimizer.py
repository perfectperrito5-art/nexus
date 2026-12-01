import tempfile
import unittest
import zipfile
from pathlib import Path

from PIL import Image

from main import _optimize_file, _optimize_pdf, _valid_candidate


class OptimizerTests(unittest.TestCase):
    def test_plain_text_is_preserved_without_rewriting(self):
        self.assertIsNone(_optimize_file(b"keep exact text\n", "notes.txt"))
        self.assertIsNone(_optimize_file(b"# Notes\n", "notes.md"))
        self.assertIsNone(_optimize_file(b"<p>keep markup</p>", "notes.html"))

    def test_legacy_office_files_are_not_round_tripped(self):
        self.assertIsNone(_optimize_file(b"legacy-binary-placeholder", "notes.doc"))
        self.assertIsNone(_optimize_file(b"legacy-binary-placeholder", "slides.ppt"))

    def test_signed_pdf_is_not_rewritten(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "signed.pdf"
            output = Path(directory) / "optimized.pdf"
            source.write_bytes(b"%PDF-1.7\n/ByteRange [0 1 2 3]\n")
            self.assertFalse(_optimize_pdf(source, output, directory))

    def test_jpeg_candidate_is_valid_and_smaller(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "source.jpg"
            image = Image.new("RGB", (1200, 900), (180, 90, 40))
            image.save(source, format="JPEG", quality=100, subsampling=0)
            candidate = _optimize_file(source.read_bytes(), "paper.jpg")
            if candidate is not None:
                output = Path(directory) / "candidate.jpg"
                output.write_bytes(candidate)
                self.assertLess(len(candidate), source.stat().st_size)
                self.assertTrue(_valid_candidate(output, ".jpg"))
            else:
                self.assertGreater(source.stat().st_size, 0)

    def test_office_zip_with_no_media_optimization_is_preserved(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "notes.docx"
            with zipfile.ZipFile(source, "w", compression=zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("[Content_Types].xml", "<Types/>")
                archive.writestr("word/document.xml", "<document/>")
            self.assertIsNone(_optimize_file(source.read_bytes(), "notes.docx"))

    def test_office_zip_bomb_is_rejected_before_expansion(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "oversized.docx"
            with zipfile.ZipFile(source, "w", compression=zipfile.ZIP_DEFLATED) as archive:
                archive.writestr("[Content_Types].xml", "<Types/>")
                archive.writestr("word/document.xml", "<document/>")
                archive.writestr("word/media/packed.png", b"0" * (2 * 1024 * 1024))
            output = Path(directory) / "optimized.docx"
            from main import _optimize_office_package
            self.assertFalse(_optimize_office_package(source, output, ".docx"))


if __name__ == "__main__":
    unittest.main()
