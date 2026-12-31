// Titles copied from real Bdjobs pages on 31 Dec 2026, except where marked as made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLink, parseTitle } from '../job-tracker-extension/lib.js';

const PAGE = 'https://bdjobs.com/h/details/1571740?ln=1';
const blank = { title: '', company: '' };

for (const [tab, title, company] of [
  ['Manager (Sales and Marketing) : DAO Energy Limited || Bdjobs.com', 'Manager (Sales and Marketing)', 'DAO Energy Limited'],
  ['Branch Accountant / শাখা হিসাবরক্ষক : Manabik Shahajya Sangstha (MSS) || Bdjobs.com', 'Branch Accountant / শাখা হিসাবরক্ষক', 'Manabik Shahajya Sangstha (MSS)'],
  ['Operations Officer - Procurement, Administration : SNV Netherlands Development Organisation, Bangladesh || Bdjobs.com',
    'Operations Officer - Procurement, Administration', 'SNV Netherlands Development Organisation, Bangladesh'],
  ['Officer: Accounts : Acme Ltd || Bdjobs.com', 'Officer: Accounts', 'Acme Ltd'], // made up
]) {
  test(`Bdjobs title is split: ${title}`, () => assert.deepEqual(parseTitle(tab, PAGE), { title, company }));
}

test('a Bdjobs title that could be split in two places stays blank', () => { // made up
  assert.deepEqual(parseTitle('Officer : Accounts : Acme Ltd || Bdjobs.com', PAGE), blank);
});

test('Bdjobs pages that are not a job stay blank', () => {
  assert.deepEqual(parseTitle('Jobs', 'https://bdjobs.com/h/jobs'), blank);
  assert.deepEqual(parseTitle('Largest Job Site in Bangladesh, Search Jobs | Bdjobs.com', 'https://bdjobs.com/h/'), blank);
});

test('the Bdjobs pattern is not used on other sites', () => {
  assert.deepEqual(parseTitle('Officer : Acme Ltd || Bdjobs.com', 'https://example.com/jobs/1'), blank);
});

test('a Bdjobs link keeps the job number and drops the language', () => {
  assert.equal(cleanLink(PAGE), 'https://bdjobs.com/h/details/1571740');
});
