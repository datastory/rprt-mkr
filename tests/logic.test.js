const test = require('node:test');
const assert = require('node:assert');
const { makeEnv } = require('./harness');

const { ctx, run } = makeEnv();
const d = (s) => new Date(s + 'T12:00:00Z');
const call = (expr) => run(expr);

test('monday of week', () => {
  assert.strictEqual(run(`weekMonday(new Date('2026-12-08T11:00:00Z')).toISOString().slice(0,10)`), '2026-12-07');
  assert.strictEqual(run(`weekMonday(new Date('2026-12-11T23:59:00Z')).toISOString().slice(0,10)`), '2026-12-07');
  assert.strictEqual(run(`weekMonday(new Date('2026-12-07T00:00:00Z')).toISOString().slice(0,10)`), '2026-12-07');
});

test('week number = count of Mondays so far this year', () => {
  const w = (d) => run(`weekNumber(new Date('${d}T00:00:00Z'))`);
  assert.strictEqual(w('2026-12-07'), 49); // the example from the report
  assert.strictEqual(w('2026-11-30'), 48);
  assert.strictEqual(w('2026-01-05'), 1); // first Monday of 2026
  assert.strictEqual(w('2026-12-28'), 52);
  assert.strictEqual(w('2025-12-29'), 52); // belongs to 2025
  assert.strictEqual(w('2025-12-08'), 49);
  assert.strictEqual(w('2027-01-04'), 1);
  assert.strictEqual(w('2024-01-01'), 1); // year starting on a Monday
  assert.strictEqual(w('2024-12-30'), 53);
});

test('range formatting', () => {
  assert.strictEqual(run(`formatRange(new Date('2026-12-07T00:00:00Z'))`), '7. – 11. 12.');
  assert.strictEqual(run(`formatRange(new Date('2026-11-30T00:00:00Z'))`), '30. 11. – 4. 12.');
  assert.strictEqual(run(`formatRange(new Date('2026-12-28T00:00:00Z'))`), '28. 12. – 1. 1.');
});

test('names', () => {
  assert.strictEqual(run(`reportName(5)`), 'Report_SR_05');
  assert.strictEqual(run(`weekFromName('Report_SR_49')`), 49);
  assert.strictEqual(run(`weekFromName('Report_SR_49.docx')`), 49);
  assert.strictEqual(run(`weekFromName('Report_SR_5')`), 5);
  assert.strictEqual(run(`weekFromName('notes')`), null);
});

test('classify: last years same-week file is stale, not current', () => {
  const r = run(`classify([{id:'o',name:'Report_SR_49',created:new Date('2026-12-02T10:00:00Z')}], 49, new Date('2027-12-07T11:00:00Z'))`);
  assert.strictEqual(r.current, null);
  assert.strictEqual(r.stale.length, 1);
});

test('pickSource: newest non-stale, falls back to stale', () => {
  assert.strictEqual(run(`(() => {
    const files=[{id:'a',name:'Report_SR_49',created:new Date('2026-12-02')},{id:'b',name:'Report_SR_48',created:new Date('2027-11-30')},{id:'c',name:'x',created:new Date('2027-12-01')}];
    const {stale}=classify(files,49,new Date('2027-12-07')); return pickSource(files,stale).id; })()`), 'b');
  assert.strictEqual(run(`(() => {
    const files=[{id:'a',name:'Report_SR_49',created:new Date('2026-12-02')}];
    const {stale}=classify(files,49,new Date('2027-12-07')); return pickSource(files,stale).id; })()`), 'a');
});

test('locateEdit finds only the number / dates', () => {
  const w = run(`locateEdit('REPORT:  49. týden', 'week', 50)`);
  assert.deepStrictEqual({ ...w }, { start: 9, end: 11, text: '50' });
  const r = run(`locateEdit('Období: 14. – 18. 12.', 'range', '7. – 11. 12.')`);
  assert.strictEqual('Období: 14. – 18. 12.'.slice(r.start, r.end), '14. – 18. 12.');
  assert.strictEqual(run(`locateEdit('nothing', 'week', 1)`), null);
});
