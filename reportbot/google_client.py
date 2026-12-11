"""Thin wrappers around the Google Drive and Gmail APIs (acting as the user)."""
import base64
import io
import os
from email.message import EmailMessage

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseUpload

from .reports import DriveFile, parse_time

SCOPES = [
    "https://www.googleapis.com/auth/drive",
    "https://www.googleapis.com/auth/gmail.send",
]
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
FOLDER_MIME = "application/vnd.google-apps.folder"
ARCHIVE_NAME = "Archiv"
RETRIES = 3


def require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise SystemExit(f"Missing required environment variable: {name}")
    return value


def credentials() -> Credentials:
    return Credentials(
        token=None,
        refresh_token=require_env("GOOGLE_REFRESH_TOKEN"),
        client_id=require_env("GOOGLE_CLIENT_ID"),
        client_secret=require_env("GOOGLE_CLIENT_SECRET"),
        token_uri="https://oauth2.googleapis.com/token",
    )


def drive_service():
    return build("drive", "v3", credentials=credentials(), cache_discovery=False)


def gmail_service():
    return build("gmail", "v1", credentials=credentials(), cache_discovery=False)


def _to_file(item: dict) -> DriveFile:
    return DriveFile(
        id=item["id"],
        name=item["name"],
        created=parse_time(item["createdTime"]),
        link=item.get("webViewLink", ""),
    )


def list_files(drive, folder_id: str) -> list[DriveFile]:
    """All non-trashed, non-folder files directly in the folder."""
    query = (
        f"'{folder_id}' in parents and trashed = false "
        f"and mimeType != '{FOLDER_MIME}'"
    )
    files, token = [], None
    while True:
        resp = (
            drive.files()
            .list(
                q=query,
                fields="nextPageToken, files(id, name, createdTime, webViewLink)",
                pageSize=1000,
                pageToken=token,
            )
            .execute(num_retries=RETRIES)
        )
        files += [_to_file(i) for i in resp.get("files", [])]
        token = resp.get("nextPageToken")
        if not token:
            return files


def download(drive, file_id: str) -> bytes:
    return drive.files().get_media(fileId=file_id).execute(num_retries=RETRIES)


def upload_docx(drive, folder_id: str, name: str, data: bytes) -> DriveFile:
    media = MediaIoBaseUpload(io.BytesIO(data), mimetype=DOCX_MIME, resumable=False)
    item = (
        drive.files()
        .create(
            body={"name": name, "parents": [folder_id]},
            media_body=media,
            fields="id, name, createdTime, webViewLink",
        )
        .execute(num_retries=RETRIES)
    )
    return _to_file(item)


def archive_folder_id(drive, folder_id: str) -> str:
    """Id of the 'Archiv' subfolder, created if missing."""
    query = (
        f"'{folder_id}' in parents and trashed = false "
        f"and mimeType = '{FOLDER_MIME}' and name = '{ARCHIVE_NAME}'"
    )
    found = drive.files().list(q=query, fields="files(id)").execute(num_retries=RETRIES)
    if found.get("files"):
        return found["files"][0]["id"]
    created = (
        drive.files()
        .create(
            body={"name": ARCHIVE_NAME, "mimeType": FOLDER_MIME, "parents": [folder_id]},
            fields="id",
        )
        .execute(num_retries=RETRIES)
    )
    return created["id"]


def move_to_archive(drive, folder_id: str, archive_id: str, file: DriveFile) -> None:
    drive.files().update(
        fileId=file.id,
        addParents=archive_id,
        removeParents=folder_id,
        fields="id",
    ).execute(num_retries=RETRIES)


def ensure_anyone_can_view(drive, file_id: str) -> str:
    """Make the file readable (and downloadable) by anyone with the link.

    Returns the file's web link.
    """
    perms = (
        drive.permissions()
        .list(fileId=file_id, fields="permissions(type, role)")
        .execute(num_retries=RETRIES)
        .get("permissions", [])
    )
    if not any(p["type"] == "anyone" for p in perms):
        drive.permissions().create(
            fileId=file_id,
            body={"type": "anyone", "role": "reader", "allowFileDiscovery": False},
        ).execute(num_retries=RETRIES)
    item = (
        drive.files()
        .update(
            fileId=file_id,
            body={"copyRequiresWriterPermission": False},  # keep download allowed
            fields="webViewLink",
        )
        .execute(num_retries=RETRIES)
    )
    return item["webViewLink"]


def send_mail(gmail, to: str, subject: str, body: str) -> None:
    msg = EmailMessage()
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(body, charset="utf-8", cte="base64")
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
    gmail.users().messages().send(userId="me", body={"raw": raw}).execute(
        num_retries=RETRIES
    )
