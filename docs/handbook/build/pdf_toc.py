# Page numbers and bookmarks of the handbook PDF (called by build.mjs; needs PyMuPDF: pip install pymupdf).
#   pdf_toc.py find    <pdf> <heads.json> <pages.json>          -> writes {anchor: page} for every heading
#   pdf_toc.py check   <pdf> <heads.json> <pages.json>          -> stops when a heading moved to another page
#   pdf_toc.py outline <pdf> <heads.json> <pages.json> <out>    -> saves the PDF with bookmarks
# A heading is found by its text in a large font (chapters 20 pt and more, sections 13 pt and more), in the order of the
# handbook, so the small entries of the contents page never count.
import json
import re
import sys

import fitz  # PyMuPDF

SIZE = {1: 20.0, 2: 13.0}


def norm(s):
    return re.sub(r"\s+", " ", s.replace(" ", " ")).strip().lower()


def big_blocks(page, min_size):
    out = []
    for b in page.get_text("dict")["blocks"]:
        spans = [s for line in b.get("lines", []) for s in line["spans"] if s["text"].strip()]
        if spans and max(s["size"] for s in spans) >= min_size:
            out.append(norm(" ".join(s["text"] for s in spans)))
    return out


def find(pdf, heads):
    doc = fitz.open(pdf)
    cache = {}
    pages, p = {}, 0
    for h in heads:
        want, size = norm(h["text"]), SIZE[h["lv"]]
        hit = None
        for n in range(p, doc.page_count):
            key = (n, size)
            if key not in cache:
                cache[key] = big_blocks(doc[n], size)
            if want in cache[key]:
                hit = n
                break
        if hit is None:
            sys.exit("heading not found in the PDF: " + h["text"])
        pages[h["id"]] = hit + 1
        p = hit
    return pages


def main():
    cmd, pdf, heads_f, pages_f = sys.argv[1:5]
    heads = json.load(open(heads_f, encoding="utf-8"))
    if cmd == "find":
        json.dump(find(pdf, heads), open(pages_f, "w", encoding="utf-8"))
    elif cmd == "check":
        old, new = json.load(open(pages_f, encoding="utf-8")), find(pdf, heads)
        moved = [h["text"] for h in heads if old[h["id"]] != new[h["id"]]]
        if moved:
            sys.exit("page numbers moved in the final print: " + ", ".join(moved))
    elif cmd == "outline":
        pages = json.load(open(pages_f, encoding="utf-8"))
        doc = fitz.open(pdf)
        doc.set_toc([[h["lv"], h["text"], pages[h["id"]]] for h in heads])
        doc.set_metadata({"title": "3DBE Handbook", "subject": "User handbook of 3DBE, the 3D blockout editor (vio edition)", "author": "3DBE vio edition"})
        doc.save(sys.argv[5], garbage=3, deflate=True)
    else:
        sys.exit("unknown command " + cmd)


main()
