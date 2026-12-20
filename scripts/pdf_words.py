"""Rebuild the fallback vocabulary with python scripts/pdf_words.py (requires pymupdf and rapidocr_onnxruntime)."""
import json
import re
from pathlib import Path
import pymupdf

root = Path(__file__).resolve().parents[1]
index = {}
ocr = None
for path in sorted((root / "public/pdfs").glob("*.pdf")):
    with pymupdf.open(path) as doc:
        lines = "\n".join(page.get_text() for page in doc).splitlines()
        if len(re.findall(r"\b[^\W\d_]{4,}\b", " ".join(lines))) < 12:
            if ocr is None:
                from rapidocr_onnxruntime import RapidOCR
                ocr = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1)
            lines = []
            for page in doc:
                results, _ = ocr(page.get_pixmap(dpi=140).tobytes("png"))
                lines.extend(text for _, text, confidence in results or [] if confidence >= 0.85)
    body = " ".join(line for line in lines[1:] if not re.search(
        r"©|copyright|ccli|https?://|www\.|todos los derechos", line, re.I))
    words = sorted(set(re.findall(r"\b[a-záéíóúñü]{3,}\b|\bfe\b", body.lower())))
    if len(words) >= 5:
        index[path.name.lower()] = " ".join(words)
(root / "src/data/pdfWords.json").write_text(
    json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
print(len(index), "PDFs")
