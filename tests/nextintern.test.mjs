// Titles copied from real NextIntern pages on 31 Dec 2026, except where marked as made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanLink, parseTitle, siteName } from '../job-tracker-extension/lib.js';

const PAGE = 'https://nextinternbd.com/internship/11741224-1c09-4b46-9dd7-c6fc84c7d6d5';
const blank = { title: '', company: '' };

for (const [tab, title, company] of [
  ['Research Intern at ARK Foundation Bangladesh | NextIntern', 'Research Intern', 'ARK Foundation Bangladesh'],
  ['ULIP – Customer Business Development (Sales) Intern at Unilever Bangladesh | NextIntern', 'ULIP – Customer Business Development (Sales) Intern', 'Unilever Bangladesh'],
  ['Intern at Department of Jute, Ministry of Textiles and Jute | NextIntern', 'Intern', 'Department of Jute, Ministry of Textiles and Jute'],
]) {
  test(`NextIntern title is split: ${title}`, () => assert.deepEqual(parseTitle(tab, PAGE), { title, company }));
}

test('a NextIntern title that could be split in two places stays blank', () => { // made up
  assert.deepEqual(parseTitle('Intern at Large at Acme Ltd | NextIntern', PAGE), blank);
});

test('NextIntern pages that are not an internship stay blank', () => { // second title made up
  assert.deepEqual(parseTitle('NextIntern Bangladesh: verified internships for students', 'https://nextinternbd.com/'), blank);
  assert.deepEqual(parseTitle('Internships at Unilever Bangladesh | NextIntern', 'https://nextinternbd.com/org/unilever-bangladesh'), blank);
});

test('the site is shown as NextIntern', () => assert.equal(siteName(PAGE), 'NextIntern'));

test('a NextIntern link keeps the internship and drops tracking', () => assert.equal(cleanLink(PAGE + '?utm_source=x'), PAGE));

test('Beton Kemon salary pages are never mistaken for a job', () => {
  for (const page of ['roles/software-engineer', 'c/bdjobs', 'benchmark']) {
    assert.deepEqual(parseTitle('Software Engineer salary in Bangladesh', `https://www.betonkemon.com/en/${page}`), blank);
  }
});
