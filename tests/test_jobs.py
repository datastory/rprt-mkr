"""End-to-end run of both jobs against an in-memory fake of Google."""
import io
from datetime import datetime, timezone

from docx import Document

from reportbot import create_report, send_report
from reportbot import google_client as g
from reportbot.reports import DriveFile


def make_docx(week, rng):
    doc = Document()
    doc.add_paragraph(f"TÝDENNÍ REPORT:  {week}. týden ")
    doc.add_paragraph(f"Období: {rng}")
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


class FakeDrive:
    def __init__(self):
        self.files, self.blobs, self.archived, self.sent, self.shared = [], {}, [], [], []

    def add(self, id_, name, created, blob=b""):
        self.files.append(DriveFile(id_, name, datetime.fromisoformat(created).replace(tzinfo=timezone.utc), f"https://x/{id_}"))
        self.blobs[id_] = blob


def install(monkeypatch, fake):
    monkeypatch.setenv("DRIVE_FOLDER_ID", "folder")
    monkeypatch.setenv("REPORT_RECIPIENT", "jan.cibulka@rozhlas.cz")
    monkeypatch.setattr(g, "drive_service", lambda: object())
    monkeypatch.setattr(g, "gmail_service", lambda: object())
    monkeypatch.setattr(g, "list_files", lambda d, f: list(fake.files))
    monkeypatch.setattr(g, "download", lambda d, i: fake.blobs[i])
    monkeypatch.setattr(g, "upload_docx", lambda d, f, n, data: (fake.add("new", n, "2026-12-08T11:00:00", data), fake.files[-1])[1])
    monkeypatch.setattr(g, "archive_folder_id", lambda d, f: "arch")
    monkeypatch.setattr(g, "move_to_archive", lambda d, f, a, file: fake.archived.append(file.name))
    monkeypatch.setattr(g, "ensure_anyone_can_view", lambda d, i: fake.shared.append(i) or f"https://x/{i}")
    monkeypatch.setattr(g, "send_mail", lambda gm, to, subj, body: fake.sent.append((to, subj, body)))


def test_tuesday_creates_then_is_idempotent(monkeypatch):
    fake = FakeDrive()
    fake.add("a", "Report_SR_49.docx", "2026-12-01T10:00:00", make_docx(49, "30. 11. – 4. 12."))
    install(monkeypatch, fake)
    assert create_report.main(["--date", "2026-12-08"]) == 0
    new = Document(io.BytesIO(fake.blobs["new"]))
    assert [p.text for p in new.paragraphs] == ["TÝDENNÍ REPORT:  50. týden ", "Období: 7. – 11. 12."]
    assert fake.files[-1].name == "Report_SR_50.docx"
    n = len(fake.files)
    assert create_report.main(["--date", "2026-12-08"]) == 0  # second run
    assert len(fake.files) == n


def test_tuesday_dry_run_writes_nothing(monkeypatch):
    fake = FakeDrive()
    fake.add("a", "Report_SR_49.docx", "2026-12-01T10:00:00", make_docx(49, "30. 11. – 4. 12."))
    install(monkeypatch, fake)
    assert create_report.main(["--date", "2026-12-08", "--dry-run"]) == 0
    assert len(fake.files) == 1


def test_tuesday_archives_last_years_same_week(monkeypatch):
    fake = FakeDrive()
    fake.add("old", "Report_SR_50.docx", "2025-12-09T10:00:00", make_docx(50, "8. – 12. 12."))
    fake.add("a", "Report_SR_49.docx", "2026-12-01T10:00:00", make_docx(49, "30. 11. – 4. 12."))
    install(monkeypatch, fake)
    assert create_report.main(["--date", "2026-12-08"]) == 0
    assert fake.archived == ["Report_SR_50.docx"]


def test_tuesday_fails_without_source(monkeypatch):
    fake = FakeDrive()
    install(monkeypatch, fake)
    assert create_report.main(["--date", "2026-12-08"]) == 1


def test_thursday_sends_mail_with_link(monkeypatch):
    fake = FakeDrive()
    fake.add("r", "Report_SR_50.docx", "2026-12-08T11:00:00")
    install(monkeypatch, fake)
    assert send_report.main(["--date", "2026-12-10"]) == 0
    to, subject, body = fake.sent[0]
    assert to == "jan.cibulka@rozhlas.cz"
    assert subject == "Report SR – 50. týden"
    assert body.rstrip().endswith("https://x/r") and "za nás je report hotový." in body


def test_thursday_sends_nothing_if_report_missing(monkeypatch):
    fake = FakeDrive()
    fake.add("a", "Report_SR_49.docx", "2026-12-01T10:00:00")
    install(monkeypatch, fake)
    assert send_report.main(["--date", "2026-12-10"]) == 1
    assert fake.sent == []
