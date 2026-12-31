import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const EXTENSION = new URL('../job-tracker-extension/', import.meta.url);
const read = (file) => readFileSync(new URL(file, EXTENSION), 'utf8');

test('the extension and the sheet menu are both called JobLedger', () => {
  assert.equal(JSON.parse(read('manifest.json')).name, 'JobLedger');
  assert.match(read('sheet-script.js'), /createMenu\('JobLedger'\)/);
});

test('the old name is not shown anywhere', () => {
  const shown = readdirSync(EXTENSION).filter((f) => /\.(js|html|json)$/.test(f)).map((f) => [f, read(f)]);
  shown.push(['START-HERE.txt', readFileSync(new URL('../START-HERE.txt', import.meta.url), 'utf8')]);
  assert.deepEqual(shown.filter(([, text]) => /job tracker/i.test(text)).map(([f]) => f), []);
});
