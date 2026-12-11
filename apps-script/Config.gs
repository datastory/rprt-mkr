/** Edit the values below, nothing else is needed. */
const CONFIG = {
  // Last part of the Drive folder URL: https://drive.google.com/drive/folders/<THIS>
  FOLDER_ID: 'PUT_FOLDER_ID_HERE',
  RECIPIENT: 'jan.cibulka@rozhlas.cz',
  ARCHIVE_FOLDER_NAME: 'Archiv',
  // For testing only: pretend today is this day, e.g. '2026-12-08'. Leave '' normally.
  TEST_DATE: '',
};

const EMAIL_BODY = `Ahoj,
za nás je report hotový.

Dík!

[URL_TO_REPORT]
`;
const URL_PLACEHOLDER = '[URL_TO_REPORT]';
