/**
 * Weekly report automation.
 *   Tuesday  ~11:00 UTC  createWeeklyReport  - copy last week's Google Doc, update header
 *   Thursday ~13:00 UTC  sendWeeklyReport    - share by link, e-mail the link
 * Run installTriggers() once to set the schedule. See SETUP.md.
 */

// ---------- entry points (these are what triggers / you run) ----------
function createWeeklyReport() { guarded_('create', () => runCreate_(false)); }
function createWeeklyReportDryRun() { runCreate_(true); }
function sendWeeklyReport() { guarded_('send', () => runSend_(false, false)); }
function sendWeeklyReportDryRun() { runSend_(true, false); }
/** Sends again even if this week's mail already went out. */
function sendWeeklyReportAgain() { runSend_(false, true); }

function installTriggers() {
  const ours = ['createWeeklyReport', 'sendWeeklyReport'];
  ScriptApp.getProjectTriggers()
    .filter((t) => ours.includes(t.getHandlerFunction()))
    .forEach((t) => ScriptApp.deleteTrigger(t));
  // atHour + nearMinute(0): Google runs it within about +-15 minutes of the time.
  ScriptApp.newTrigger('createWeeklyReport').timeBased().inTimezone('UTC')
    .onWeekDay(ScriptApp.WeekDay.TUESDAY).atHour(11).nearMinute(0).create();
  ScriptApp.newTrigger('sendWeeklyReport').timeBased().inTimezone('UTC')
    .onWeekDay(ScriptApp.WeekDay.THURSDAY).atHour(13).nearMinute(0).create();
  console.log('Triggers installed: Tuesday ~11:00 UTC, Thursday ~13:00 UTC');
}

// ---------- jobs ----------
function runCreate_(dryRun) {
  const now = now_();
  const monday = weekMonday(now);
  const week = weekNumber(monday);
  const name = reportName(week);
  const rangeText = formatRange(monday);
  console.log(`Target: ${name} (week ${week}, ${rangeText})${dryRun ? ' [dry run]' : ''}`);

  const folder = folder_();
  const files = listReports_(folder);
  const { current, stale } = classify(files, week, now);
  if (current) {
    console.log(`${current.name} already exists - nothing to do.`);
    return;
  }
  const source = pickSource(files, stale);
  if (!source) {
    throw new Error('No Google Doc named Report_SR_NN found in the folder. ' +
      'Convert last report to Google Docs (see SETUP.md) and put it there.');
  }
  console.log(`Copying from: ${source.name}`);

  if (dryRun) {
    const counts = countHeaderMatches_(DocumentApp.openById(source.id));
    console.log(`Header check on source: ${JSON.stringify(counts)}. ` +
      `Would create ${name} and archive ${stale.length} old file(s).`);
    if (!counts.week || !counts.range) throw new Error(headerError_(counts));
    return;
  }

  const copy = source.file.makeCopy(name, folder);
  try {
    updateDocument_(copy.getId(), week, rangeText);
  } catch (err) {
    copy.setTrashed(true); // never leave a half-edited report behind
    throw err;
  }
  if (stale.length) {
    const archive = archiveFolder_(folder);
    stale.forEach((f) => { console.log(`Archiving last year's ${f.name}`); f.file.moveTo(archive); });
  }
  console.log(`Created ${name}: ${copy.getUrl()}`);
}

function runSend_(dryRun, force) {
  const now = now_();
  const monday = weekMonday(now);
  const week = weekNumber(monday);
  const name = reportName(week);
  console.log(`Looking for ${name}${dryRun ? ' [dry run]' : ''}`);

  const { current } = classify(listReports_(folder_()), week, now);
  if (!current) throw new Error(`${name} not found in the folder - nothing sent.`);

  const key = monday.toISOString().slice(0, 10);
  const props = PropertiesService.getScriptProperties();
  if (!force && props.getProperty('lastSentWeek') === key) {
    console.log('Already sent for this week - skipping (use sendWeeklyReportAgain to resend).');
    return;
  }
  const subject = `Report SR – ${week}. týden`;
  if (dryRun) {
    console.log(`Would share ${current.name} and mail '${subject}' to ${CONFIG.RECIPIENT}`);
    return;
  }
  current.file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  const body = EMAIL_BODY.replace(URL_PLACEHOLDER, current.file.getUrl());
  MailApp.sendEmail({ to: CONFIG.RECIPIENT, subject, body });
  props.setProperty('lastSentWeek', key);
  console.log(`Sent '${subject}' to ${CONFIG.RECIPIENT}`);
}

// ---------- Drive / Docs helpers ----------
function now_() {
  if (CONFIG.TEST_DATE) return new Date(CONFIG.TEST_DATE + 'T12:00:00Z');
  return new Date();
}

function folder_() {
  if (!CONFIG.FOLDER_ID || CONFIG.FOLDER_ID === 'PUT_FOLDER_ID_HERE') {
    throw new Error('Set CONFIG.FOLDER_ID in Config.gs');
  }
  return DriveApp.getFolderById(CONFIG.FOLDER_ID);
}

function listReports_(folder) {
  const files = [];
  const it = folder.getFilesByType(MimeType.GOOGLE_DOCS);
  while (it.hasNext()) {
    const f = it.next();
    files.push({ id: f.getId(), name: f.getName(), created: f.getDateCreated(), file: f });
  }
  return onlyReports(files);
}

function archiveFolder_(folder) {
  const it = folder.getFoldersByName(CONFIG.ARCHIVE_FOLDER_NAME);
  return it.hasNext() ? it.next() : folder.createFolder(CONFIG.ARCHIVE_FOLDER_NAME);
}

function roots_(doc) {
  return [doc.getBody(), doc.getHeader(), doc.getFooter()].filter(Boolean);
}

function findAll_(doc, pattern) {
  const hits = [];
  roots_(doc).forEach((root) => {
    let r = root.findText(pattern);
    while (r) { hits.push(r); r = root.findText(pattern, r); }
  });
  return hits;
}

function countHeaderMatches_(doc) {
  return { week: findAll_(doc, WEEK_FIND).length, range: findAll_(doc, RANGE_FIND).length };
}

function headerError_(counts) {
  const missing = [];
  if (!counts.week) missing.push("'TÝDENNÍ REPORT: NN. týden'");
  if (!counts.range) missing.push("'Období: D. – D. M.'");
  return 'Not found in the document: ' + missing.join(', ');
}

/** Rewrites week number and date range in the (copied) document. */
function updateDocument_(docId, week, rangeText) {
  const doc = DocumentApp.openById(docId);
  const counts = countHeaderMatches_(doc);
  if (!counts.week || !counts.range) throw new Error(headerError_(counts));
  [['week', WEEK_FIND, week], ['range', RANGE_FIND, rangeText]].forEach(([kind, pattern, value]) => {
    // search again for each kind: editing the first changes text offsets
    findAll_(doc, pattern).reverse().forEach((hit) => replaceMatch_(hit, kind, value));
  });
  doc.saveAndClose();
}

/** Replaces just the number/date inside a match, keeping the text formatting. */
function replaceMatch_(hit, kind, value) {
  const text = hit.getElement().asText();
  const start = hit.isPartial() ? hit.getStartOffset() : 0;
  const end = hit.isPartial() ? hit.getEndOffsetInclusive() : text.getText().length - 1;
  const edit = locateEdit(text.getText().substring(start, end + 1), kind, value);
  if (!edit) throw new Error(`Unexpected text while updating ${kind}`);
  const from = start + edit.start;
  const attrs = text.getAttributes(from);
  text.deleteText(from, start + edit.end - 1);
  text.insertText(from, edit.text);
  text.setAttributes(from, from + edit.text.length - 1, attrs);
}

function guarded_(label, fn) {
  try {
    fn();
  } catch (err) {
    MailApp.sendEmail(
      Session.getEffectiveUser().getEmail(),
      `Weekly report automation FAILED (${label})`,
      `${err && err.message}\n\n${err && err.stack}`
    );
    throw err;
  }
}
