import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { makeSheet } from './fake-sheet.mjs';

const KEY = 'ab'.repeat(32);
const JOB = { title: 'Project Officer', company: 'Acme', link: 'https://bdjobs.com/h/details/1' };
const entry = (values) => ({ id: randomUUID(), date: '2026-12-31', status: 'Applied', ...JOB, ...values });
/** Saves JOB first, then answers what happens to a second job. */
const second = (values, first = {}) => {
  const sheet = makeSheet(KEY);
  assert.equal(sheet.post({ action: 'save', key: KEY, entry: entry(first) }).code, 'saved');
  const { code, same, date } = sheet.post({ action: 'save', key: KEY, entry: entry(values) });
  return { code, same, date, rows: sheet.rows().length };
};
const ELSEWHERE = 'https://example.com/jobs/9';
const byName = { code: 'duplicate', same: 'name', date: '31 Dec 2026', rows: 1 };

test('the same link is reported as the same job', () => {
  assert.deepEqual(second({ title: 'Something else' }), { code: 'duplicate', same: 'link', date: '31 Dec 2026', rows: 1 });
});

test('another link with the same title and company is reported as a possible match', () => {
  assert.deepEqual(second({ link: 'https://bdjobs.com/h/details/2' }), byName);
});

for (const [a, b] of [['Acme', 'Acme Ltd.'], ['ACME Limited', 'Acme Ltd'], ['Acme Pvt. Ltd.', 'Acme'], ['Acme Co., Ltd', 'acme'], ['আলফা লিমিটেড', 'আলফা'],
  ['Zubion Development Solutions Limited ( ZDSL)', 'Zubion Development Solutions Ltd. (ZDSL)']]) {
  test(`"${a}" and "${b}" are the same company`, () => assert.deepEqual(second({ company: b, link: ELSEWHERE }, { company: a }), byName));
}

for (const [a, b] of [['Green', 'Green Dot Ltd'], ['Limited', 'Company'], ['কি', 'কা'], ['Costco', 'Cost'], ['!!!', '???']]) {
  test(`"${a}" and "${b}" are different companies`, () => assert.equal(second({ company: b, link: ELSEWHERE }, { company: a }).code, 'saved'));
}

test('the same company with another title is a new job', () => assert.equal(second({ title: 'Accountant', link: ELSEWHERE }).code, 'saved'));

test('a missing, empty or wrong key saves nothing and learns nothing', () => {
  const sheet = makeSheet(KEY);
  for (const key of [undefined, '', null, 'cd'.repeat(32), [KEY]]) {
    assert.deepEqual(sheet.post({ action: 'save', key, entry: entry() }), { ok: false, code: 'refused', app: 'job-tracker', v: 1 });
  }
  assert.equal(sheet.rows().length, 0);
});
