// Loads the Apps Script files into one VM context with in-memory fakes of Google services.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = ['Config.gs', 'Logic.gs', 'Code.gs']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', 'apps-script', f), 'utf8'))
  .join('\n');

// ---- fake Docs ----
class FakeText {
  constructor(s, attrs) { this.chars = [...s]; this.attrs = this.chars.map((_, i) => ({ ...(attrs && attrs[i]) })); }
  asText() { return this; }
  getText() { return this.chars.join(''); }
  getAttributes(i) { return { ...this.attrs[i] }; }
  deleteText(a, b) { this.chars.splice(a, b - a + 1); this.attrs.splice(a, b - a + 1); }
  insertText(i, s) { // inherits formatting of the char to the left, like Google
    const base = this.attrs[Math.max(i - 1, 0)] || {};
    this.chars.splice(i, 0, ...s); this.attrs.splice(i, 0, ...[...s].map(() => ({ ...base })));
  }
  setAttributes(a, b, at) { for (let i = a; i <= b; i++) this.attrs[i] = { ...at }; }
}
function toJsRegex(p) {
  const flags = p.startsWith('(?i)') ? 'i' : '';
  return new RegExp(p.replace('(?i)', '').replace(/\\x\{00A0\}/g, '\\u00a0'), flags);
}
class FakeSection {
  constructor(texts) { this.texts = texts; }
  findText(pattern, from) {
    const re = toJsRegex(pattern);
    let ti = from ? this.texts.indexOf(from.el) : 0;
    let min = from ? from.end + 1 : 0;
    for (; ti < this.texts.length; ti++, min = 0) {
      const m = re.exec(this.texts[ti].getText().slice(min));
      if (m) {
        const s = min + m.index;
        return { el: this.texts[ti], start: s, end: s + m[0].length - 1,
          getElement() { return this.el; }, isPartial() { return true; },
          getStartOffset() { return this.start; }, getEndOffsetInclusive() { return this.end; } };
      }
    }
    return null;
  }
}
const bold = (n) => Array(n).fill({ bold: true });

function makeEnv({ files = [], docs = {}, today = '2026-12-08' } = {}) {
  const log = { mails: [], moved: [], copies: [], trashed: [], shared: [], props: {}, console: [] };
  const mkFile = (f) => ({
    ...f,
    getId() { return f.id; }, getName() { return f.name; }, getDateCreated() { return new Date(f.created); },
    getUrl() { return 'https://docs.google.com/document/d/' + f.id; },
    makeCopy(name) {
      const id = 'copy' + log.copies.length;
      docs[id] = structuredCloneDoc(docs[f.id]);
      const c = mkFile({ id, name, created: new Date().toISOString() });
      log.copies.push(c); files.push(c); return c;
    },
    moveTo(folder) { log.moved.push(f.name); },
    setTrashed() { log.trashed.push(f.id); },
    setSharing(a, p) { log.shared.push([f.id, a, p]); },
  });
  const structuredCloneDoc = (d) => ({
    body: new FakeSection(d.body.texts.map((t) => new FakeText(t.getText(), t.attrs))),
    header: d.header && new FakeSection(d.header.texts.map((t) => new FakeText(t.getText(), t.attrs))),
  });
  const wrapped = files.map(mkFile); files.length = 0; files.push(...wrapped);
  const iter = (arr) => { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; };
  const folder = {
    getFilesByType: () => iter(files),
    getFoldersByName: () => iter([]),
    createFolder: () => ({ name: 'Archiv' }),
  };
  const ctx = vm.createContext({
    console: { log: (...a) => log.console.push(a.join(' ')) },
    DriveApp: { getFolderById: () => folder, Access: { ANYONE_WITH_LINK: 'ANYONE_WITH_LINK' }, Permission: { VIEW: 'VIEW' } },
    DocumentApp: { openById: (id) => ({ getBody: () => docs[id].body, getHeader: () => docs[id].header || null,
      getFooter: () => null, saveAndClose() {} }) },
    MimeType: { GOOGLE_DOCS: 'docs' },
    MailApp: { sendEmail: (m, s, b) => log.mails.push(typeof m === 'object' ? m : { to: m, subject: s, body: b }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => log.props[k], setProperty: (k, v) => { log.props[k] = v; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'me@example.com' }) },
  });
  vm.runInContext(SRC, ctx);
  vm.runInContext(`CONFIG.FOLDER_ID='folder1'; CONFIG.TEST_DATE='${today}';`, ctx);
  return { ctx, log, files, docs, run: (code) => vm.runInContext(code, ctx) };
}

// A doc whose week/range text is split into formatted pieces, like Word/Docs often does.
function reportDoc(week, range) {
  const t1 = new FakeText(`TÝDENNÍ REPORT:  ${week}. týden `, [...bold(15), ...bold(40)]);
  const t2 = new FakeText(`Období: ${range}`);
  const other = new FakeText('Každý 2. týden se schází porada.');
  return { body: new FakeSection([t1, t2, other]) };
}

module.exports = { makeEnv, reportDoc, FakeText, FakeSection };
