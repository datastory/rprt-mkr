const test = require('node:test');
const assert = require('node:assert');
const { makeEnv, reportDoc } = require('./harness');

const seed = () => ({
  files: [{ id: 'a', name: 'Report_SR_48', created: '2026-12-01T10:00:00Z' }],
  docs: { a: reportDoc(48, '30. 11. – 4. 12.') },
});
const texts = (env, id) => env.docs[id].body.texts.map((t) => t.getText());

test('Tuesday: copies, rewrites header, keeps formatting, leaves other text', () => {
  const env = makeEnv(seed());
  env.run('createWeeklyReport()');
  assert.strictEqual(env.log.copies[0].getName(), 'Report_SR_49');
  assert.deepStrictEqual(texts(env, 'copy0'), [
    'TÝDENNÍ REPORT:  49. týden ', 'Období: 7. – 11. 12.', 'Každý 2. týden se schází porada.',
  ]);
  assert.ok(env.docs.copy0.body.texts[0].getAttributes(17).bold, 'bold survives');
  assert.deepStrictEqual(texts(env, 'a')[0], 'TÝDENNÍ REPORT:  48. týden ', 'source untouched');
});

test('Tuesday: second run does nothing', () => {
  const env = makeEnv(seed());
  env.run('createWeeklyReport()');
  env.run('createWeeklyReport()');
  assert.strictEqual(env.log.copies.length, 1);
});

test('Tuesday: month boundary text', () => {
  // Tuesday 1 Dec 2026 = week 48, Monday was 30 Nov
  const env = makeEnv({
    files: [{ id: 'p', name: 'Report_SR_47', created: '2026-11-24T10:00:00Z' }],
    docs: { p: reportDoc(47, '23. – 27. 11.') },
    today: '2026-12-01',
  });
  env.run('createWeeklyReport()');
  assert.strictEqual(env.log.copies[0].getName(), 'Report_SR_48');
  assert.strictEqual(texts(env, 'copy0')[0], 'TÝDENNÍ REPORT:  48. týden ');
  assert.strictEqual(texts(env, 'copy0')[1], 'Období: 30. 11. – 4. 12.');
});

test('Tuesday: dry run changes nothing', () => {
  const env = makeEnv(seed());
  env.run('createWeeklyReportDryRun()');
  assert.strictEqual(env.log.copies.length, 0);
});

test('Tuesday: archives same-numbered file from last year', () => {
  const s = seed();
  s.files.push({ id: 'old', name: 'Report_SR_49', created: '2025-12-09T10:00:00Z' });
  s.docs.old = reportDoc(49, '8. – 12. 12.');
  const env = makeEnv(s);
  env.run('createWeeklyReport()');
  assert.deepStrictEqual(env.log.moved, ['Report_SR_49']);
  assert.strictEqual(env.log.copies[0].getName(), 'Report_SR_49');
});

test('Tuesday: broken header -> error, copy trashed, owner mailed', () => {
  const s = seed();
  s.docs.a = { body: new (require('./harness').FakeSection)([new (require('./harness').FakeText)('nothing useful')]) };
  const env = makeEnv(s);
  assert.throws(() => env.run('createWeeklyReport()'), /Not found in the document/);
  assert.deepStrictEqual(env.log.trashed, ['copy0']);
  assert.strictEqual(env.log.mails[0].to, 'me@example.com');
});

test('Tuesday: no source report -> error', () => {
  const env = makeEnv({ files: [], docs: {} });
  assert.throws(() => env.run('createWeeklyReport()'), /No Google Doc named Report_SR_NN/);
});

test('Thursday: shares by link and mails the link once', () => {
  const env = makeEnv({ ...seed(), today: '2026-12-10' });
  env.files.push({ ...env.files[0], id: 'r', name: 'Report_SR_49', created: new Date('2026-12-08T11:00:00Z'),
    getId: () => 'r', getName: () => 'Report_SR_49', getDateCreated: () => new Date('2026-12-08T11:00:00Z'),
    getUrl: () => 'https://docs.google.com/document/d/r', setSharing: (a, p) => env.log.shared.push(['r', a, p]) });
  env.run('sendWeeklyReport()');
  const m = env.log.mails[0];
  assert.strictEqual(m.to, 'jan.cibulka@rozhlas.cz');
  assert.strictEqual(m.subject, 'Report SR – 49. týden');
  assert.strictEqual(m.body, 'Ahoj,\nza nás je report hotový.\n\nDík!\n\nhttps://docs.google.com/document/d/r\n');
  assert.deepStrictEqual(env.log.shared[0], ['r', 'ANYONE_WITH_LINK', 'VIEW']);
  env.run('sendWeeklyReport()');
  assert.strictEqual(env.log.mails.length, 1, 'no duplicate mail');
  env.run('sendWeeklyReportAgain()');
  assert.strictEqual(env.log.mails.length, 2);
});

test('Thursday: no report for this week -> nothing sent to recipient', () => {
  const env = makeEnv({ ...seed(), today: '2026-12-10' });
  assert.throws(() => env.run('sendWeeklyReport()'), /not found in the folder/);
  assert.ok(env.log.mails.every((m) => m.to === 'me@example.com'));
});
