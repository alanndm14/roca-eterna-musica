from encode_theology import work, read, encode, norm, np

import json
import re
from pathlib import Path
import pymupdf

root = Path(__file__).resolve().parents[1]

ocr = None
chunks = {}
profiles = json.loads((root/"src/data/theology.js").read_text("utf8").split("export const profiles = ")[1].split(";\n")[0])
for profile in profiles:
    name = profile["file"]
    path = root/"public/pdfs"/name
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
    clean = []
    for line in lines[1:]:
        if re.search(r"©|transcrip|administrado|records|music|derechos|capo|intro|repetici|worship|final|piano|copyright|ccli|https?://|www\.|todos los derechos",line,re.I): continue
        line = re.sub(r"\b[A-G](?:[#b]?m?|maj|sus|add|dim)\d*\b|\b(?:coro|verso|estrofa|puente|intro|capo|interludio)\b|[^a-záéíóúüñA-ZÁÉÍÓÚÜÑ ]", " ",line)
        line = " ".join(line.split())
        if re.fullmatch(r"(?:(?:Do|Re|Mi|Fa|Sol|La|Si)(?:m|maj|sus|b)? *)+",line,re.I): continue
        if len(line)>6 and line not in clean: clean.append(line)
    assert clean, name
    chunks[name] = clean
(work/"lines.json").write_text(json.dumps(chunks,ensure_ascii=False),"utf8")
all_lines = []
bounds = [0]
for lines in chunks.values():
    for i in range(0,len(lines),4):
        all_lines.append(". ".join(lines[i:i+4]))
    bounds.append(len(all_lines))
vectors = encode(all_lines)
np.save(work/"songs.npy",norm(np.array([vectors[a:b].mean(0) for a,b in zip(bounds,bounds[1:])])))
