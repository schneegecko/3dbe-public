# Checks handbook.pdf after a build and renders pages to look at.
#   py -3.13 docs/handbook/build/pdf_check.py                  -> page count, bookmarks, contents page against the headings
#   py -3.13 docs/handbook/build/pdf_check.py 1 2 7            -> also renders these pages to %TEMP%\3dbe-handbook-build\page-N.png
import os
import re
import sys
import tempfile

import fitz  # PyMuPDF

HERE = os.path.dirname(os.path.abspath(__file__))
PDF = os.path.join(HERE, "..", "handbook.pdf")
OUT = os.path.join(tempfile.gettempdir(), "3dbe-handbook-build")

doc = fitz.open(PDF)
toc = doc.get_toc()
print("pages:", doc.page_count)
print("bookmarks:", len(toc), "(chapters:", sum(1 for t in toc if t[0] == 1), ")")
bad = []
for lv, title, page in toc:   # the bookmark's page must show the heading in a large font
    words = re.sub(r"\s+", " ", title).strip().lower()
    found = False
    for b in doc[page - 1].get_text("dict")["blocks"]:
        spans = [s for line in b.get("lines", []) for s in line["spans"] if s["text"].strip()]
        if spans and max(s["size"] for s in spans) >= 13 and re.sub(r"\s+", " ", " ".join(s["text"] for s in spans)).strip().lower() == words:
            found = True
    if not found:
        bad.append(f"{title} (page {page})")
contents = " ".join(doc[n].get_text() for n in range(1, toc[0][2] - 1))   # the pages between the cover and the first chapter
print("contents pages:", toc[0][2] - 2)
missing = [t for lv, t, p in toc if lv == 1 and t not in contents]
print("contents page lists every chapter:", "yes" if not missing else "NO, missing " + ", ".join(missing))
print("every bookmark lands on its heading:", "yes" if not bad else "NO: " + "; ".join(bad))
for n in sys.argv[1:]:
    os.makedirs(OUT, exist_ok=True)
    f = os.path.join(OUT, f"page-{n}.png")
    doc[int(n) - 1].get_pixmap(dpi=70).save(f)
    print("rendered", f)
sys.exit(1 if bad or missing else 0)
