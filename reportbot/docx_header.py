"""Rewrite the week number and date range in a report .docx.

Expected text (it may be split over several Word runs):

    TÝDENNÍ REPORT:  49. týden
    Období: 14. – 18. 12.

The body, tables, text boxes and non-inherited headers/footers are searched.
If either line is not found, HeaderNotFound is raised so nothing wrong is
published.
"""
import io
import re
from datetime import date

from docx import Document
from docx.oxml.ns import qn
from docx.text.paragraph import Paragraph

from .dates import format_range

NBSP = " "
WEEK_RE = re.compile(
    rf"REPORT:[\s{NBSP}]*(?P<num>\d{{1,2}})(?=\.[\s{NBSP}]*týden)", re.IGNORECASE
)
RANGE_RE = re.compile(
    rf"Období:[\s{NBSP}]*(?P<range>\d{{1,2}}\.[\s{NBSP}]*(?:\d{{1,2}}\.[\s{NBSP}]*)?"
    rf"[–—-][\s{NBSP}]*\d{{1,2}}\.[\s{NBSP}]*\d{{1,2}}\.)",
    re.IGNORECASE,
)


class HeaderNotFound(RuntimeError):
    pass


def _replace_span(runs, start: int, end: int, new: str) -> None:
    """Replace text[start:end] of the concatenated runs, keeping run formatting.

    The new text goes into the first run the span touches; the covered part of
    any following runs is removed.
    """
    offset = 0
    placed = False
    for run in runs:
        text = run.text
        run_start, run_end = offset, offset + len(text)
        offset = run_end
        if run_end <= start or run_start >= end:
            continue
        lo = max(start, run_start) - run_start
        hi = min(end, run_end) - run_start
        run.text = text[:lo] + ("" if placed else new) + text[hi:]
        placed = True


def _apply(paragraph: Paragraph, regex: re.Pattern, group: str, new: str) -> int:
    runs = paragraph.runs
    text = "".join(r.text for r in runs)
    matches = list(regex.finditer(text))
    for m in reversed(matches):  # reverse keeps earlier offsets valid
        start, end = m.span(group)
        _replace_span(runs, start, end, new)
    return len(matches)


def _paragraphs(doc):
    roots = [doc.element.body]
    for section in doc.sections:
        for part in (
            section.header,
            section.first_page_header,
            section.even_page_header,
            section.footer,
            section.first_page_footer,
            section.even_page_footer,
        ):
            if not part.is_linked_to_previous:  # don't create definitions
                roots.append(part._element)
    seen = set()
    for root in roots:
        for p in root.iter(qn("w:p")):
            if id(p) not in seen:
                seen.add(id(p))
                yield Paragraph(p, None)


def update_report_docx(data: bytes, week: int, monday: date) -> tuple[bytes, dict]:
    """Return (new_docx_bytes, {'week': n_replaced, 'range': n_replaced})."""
    doc = Document(io.BytesIO(data))
    new_range = format_range(monday)
    counts = {"week": 0, "range": 0}
    for paragraph in list(_paragraphs(doc)):
        counts["week"] += _apply(paragraph, WEEK_RE, "num", str(week))
        counts["range"] += _apply(paragraph, RANGE_RE, "range", new_range)
    missing = [k for k, v in counts.items() if v == 0]
    if missing:
        raise HeaderNotFound(
            "Could not find in the document: "
            + ", ".join({"week": "'REPORT: NN. týden'", "range": "'Období: D. – D. M.'"}[k] for k in missing)
        )
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue(), counts
