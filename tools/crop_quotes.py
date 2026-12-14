#!/usr/bin/env python3
"""Crop quote regions from the source PDFs (kept in the parent folder) into assets/quotes/<id>.png.

Snippets must avoid ligature glyphs (fi, fl) and stay within one text line.
Each quote has start/end text snippets (optionally more segments in "more").
Fails loudly (non-zero exit) if a snippet is not found or the region is empty.
"""
import json
import os
import sys

import pymupdf

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PDF_DIR = os.path.abspath(os.path.join(ROOT, '..'))
OUT = os.path.join(ROOT, 'assets', 'quotes')
PAD = 6          # horizontal padding (pt)
VPAD = 0         # vertical padding (pt); hit rects already include the font box, more would clip neighbour lines
ZOOM = 2


class CropError(Exception):
    pass


def column_clip(page, rect):
    """Full width of the text column that contains rect."""
    mid = page.rect.width / 2
    if rect.x0 < mid:
        return 54 - PAD, mid - 8 + PAD - 2
    return mid + 8 - PAD + 4, page.rect.width - 54 + PAD


def find_segment(doc, seg, qid):
    page = doc[seg['page'] - 1]
    starts = page.search_for(seg['start'])
    if not starts:
        raise CropError('%s: start snippet not found on p.%d: %r' % (qid, seg['page'], seg['start']))
    s = starts[0]
    col = s.x0 < page.rect.width / 2
    ends = [r for r in page.search_for(seg['end'])
            if (r.x0 < page.rect.width / 2) == col and r.y1 >= s.y0]
    if not ends:
        raise CropError('%s: end snippet not found after start on p.%d: %r' % (qid, seg['page'], seg['end']))
    e = ends[0]
    top = s.y0 + seg.get('start_dy', 0) - VPAD
    bottom = (e.y0 - 1) if seg.get('end_mode') == 'above' else (e.y1 + VPAD)
    x0, x1 = column_clip(page, s)
    clip = pymupdf.Rect(x0, max(top, 0), x1, min(bottom, page.rect.height))
    if clip.is_empty or clip.height < 10 or clip.width < 50:
        raise CropError('%s: empty or degenerate crop rect %s' % (qid, clip))
    if seg.get('cut_after'):
        # Blank the rest of the last line (e.g. when the quote ends mid-line at a full stop).
        cuts = [r for r in page.search_for(seg['cut_after']) if abs(r.y0 - e.y0) < 2 and r.x0 >= x0 - 2]
        if not cuts:
            raise CropError('%s: cut_after snippet not found on the last line: %r' % (qid, seg['cut_after']))
        c = cuts[-1]
        page.add_redact_annot(pymupdf.Rect(c.x1 + 0.5, e.y0 - 1, x1 + 4, e.y1 + 1), fill=(1, 1, 1))
        page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE)
    return seg['page'] - 1, clip


def render(doc, parts):
    """Render one clip, or several clips stacked vertically, to a Pixmap."""
    mat = pymupdf.Matrix(ZOOM, ZOOM)
    if len(parts) == 1:
        pno, clip = parts[0]
        return doc[pno].get_pixmap(matrix=mat, clip=clip, alpha=False)
    gap = 12
    w = max(c.width for _, c in parts)
    h = sum(c.height for _, c in parts) + gap * (len(parts) - 1)
    out = pymupdf.open()
    page = out.new_page(width=w, height=h)
    y = 0
    for pno, c in parts:
        page.show_pdf_page(pymupdf.Rect(0, y, c.width, y + c.height), doc, pno, clip=c)
        y += c.height + gap
    return page.get_pixmap(matrix=mat, alpha=False)


def main():
    quotes = json.load(open(os.path.join(ROOT, 'tools', 'quotes.json'), encoding='utf-8'))
    os.makedirs(OUT, exist_ok=True)
    failed = False
    for q in quotes:
        path = os.path.join(PDF_DIR, q['pdf'])
        try:
            if not os.path.exists(path):
                raise CropError('%s: PDF not found: %s' % (q['id'], path))
            doc = pymupdf.open(path)
            segs = [q] + q.get('more', [])
            parts = [find_segment(doc, s, q['id']) for s in segs]
            res = render(doc, parts)
            target = os.path.join(OUT, q['id'] + '.png')
            res.save(target)
            print('ok  %s -> %s' % (q['id'], target))
        except CropError as ex:
            failed = True
            print('FAIL ' + str(ex), file=sys.stderr)
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
