import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const EXTENSION = new URL('../job-tracker-extension/', import.meta.url);
const html = readFileSync(new URL('settings.html', EXTENSION), 'utf8');
const address = (letter) => `https://script.google.com/macros/s/${letter.repeat(40)}/exec`;

const stored = { key: 'a'.repeat(64), endpoint: address('A'), connected: true, saved: { x: '2026-12-31' } };
const page = Object.fromEntries([...html.matchAll(/\bid="(\w+)"/g)].map(([, id]) => [id, {
  value: '', classList: { toggle() {} }, focus() {}, addEventListener(type, run) { this[`on${type}`] = run; },
}]));
globalThis.document = { getElementById: (id) => page[id] };
globalThis.chrome = {
  storage: { local: { get: async () => structuredClone(stored), set: async (values) => { Object.assign(stored, values); }, setAccessLevel: async () => {} } },
  tabs: { create() {} },
  commands: { getAll: async () => [] },
};
await import(new URL('settings.js', EXTENSION));

async function paste(text) {
  page.endpoint.value = text;
  page.endpoint.oninput();
  await new Promise((done) => { setTimeout(done, 5); });
}

test('pasting the same script address changes nothing', async () => {
  await paste(address('A'));
  assert.equal(stored.connected, true);
  assert.deepEqual(stored.saved, { x: '2026-12-31' });
});

test('another script address needs a new test and forgets which pages were saved', async () => {
  await paste(address('B'));
  assert.equal(stored.endpoint, address('B'));
  assert.equal(stored.connected, false);
  assert.deepEqual(stored.saved, {});
});

test('an address that is not a Google script is not kept', async () => {
  await paste('https://evil.example/macros/s/' + 'A'.repeat(40) + '/exec');
  assert.equal(stored.endpoint, '');
});
