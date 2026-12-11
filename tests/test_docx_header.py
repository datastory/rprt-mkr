import io
from datetime import date

import pytest
from docx import Document

from reportbot.docx_header import HeaderNotFound, update_report_docx


def build(split_runs=True, in_header=False, with_range=True):
    doc = Document()
    target = doc.sections[0].header.paragraphs[0] if in_header else doc.add_paragraph()
    doc.add_paragraph("Report pro ředitelku Strategického rozvoje – Strategická sekce")
    if split_runs:  # Word often splits text like this
        target.add_run("TÝDENNÍ REPORT:  4").bold = True
        target.add_run("9. tý")
        target.add_run("den ")
    else:
        target.add_run("TÝDENNÍ REPORT:  49. týden ")
    if with_range:
        p = doc.add_paragraph()
        p.add_run("Období: 1")
        p.add_run("4. – 18. 12.")
    doc.add_paragraph("Každý 2. týden se schází porada.")  # must stay untouched
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def texts(data):
    doc = Document(io.BytesIO(data))
    return [p.text for p in doc.paragraphs] + [p.text for p in doc.sections[0].header.paragraphs]


@pytest.mark.parametrize("split", [True, False])
@pytest.mark.parametrize("in_header", [True, False])
def test_updates_week_and_range(split, in_header):
    out, counts = update_report_docx(build(split, in_header), 50, date(2026, 12, 7))
    assert counts == {"week": 1, "range": 1}
    t = texts(out)
    assert "TÝDENNÍ REPORT:  50. týden " in t
    assert "Období: 7. – 11. 12." in t
    assert "Každý 2. týden se schází porada." in t


def test_month_boundary_text():
    out, _ = update_report_docx(build(), 49, date(2026, 11, 30))
    assert "Období: 30. 11. – 4. 12." in texts(out)


def test_formatting_survives():
    out, _ = update_report_docx(build(), 50, date(2026, 12, 7))
    runs = [r for p in Document(io.BytesIO(out)).paragraphs for r in p.runs if "50" in r.text]
    assert runs and runs[0].bold


def test_missing_range_fails_loudly():
    with pytest.raises(HeaderNotFound):
        update_report_docx(build(with_range=False), 50, date(2026, 12, 7))
