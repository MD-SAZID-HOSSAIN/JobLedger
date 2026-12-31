// Runs the real popup.js against a stand-in for Chrome and Google. Nothing is sent anywhere.
// Run from the project folder: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const EXTENSION = new URL('../job-tracker-extension/', import.meta.url);
const html = readFileSync(new URL('popup.html', EXTENSION), 'utf8');
const formHtml = html.slice(html.indexOf('<form'), html.indexOf('</form>'));
const idsIn = (text, tags) => [...text.matchAll(new RegExp(`<(?:${tags})\\b[^>]*\\bid="(\\w+)"`, 'g'))].map((m) => m[1]);

const JOB_TAB = { url: 'https://www.linkedin.com/jobs/view/123456/', title: 'Data Analyst | Acme | LinkedIn' };
let stored, page, reply, tab = JOB_TAB, settingsOpened = 0;
globalThis.Option = class {};
globalThis.document = { getElementById: (id) => page[id] };
globalThis.chrome = {
  storage: { local: {
    get: async (names) => structuredClone(Object.fromEntries(names.filter((n) => n in stored).map((n) => [n, stored[n]]))),
    set: async (values) => { Object.assign(stored, structuredClone(values)); },
  } },
  action: { setIcon() {}, setTitle() {} },
  runtime: { openOptionsPage() { settingsOpened++; } },
  tabs: {
    query: async () => [tab],
    create() {},
  },
};
globalThis.fetch = () => reply;

function element() {
  const listeners = {};
  return {
    value: '', textContent: '', hidden: false, disabled: false,
    classList: { toggle() {} }, add() {}, focus() {}, setAttribute() {}, removeAttribute() {},
    addEventListener(type, run) { listeners[type] = run; },
    fire(type) { return listeners[type]?.({ preventDefault() {} }); },
    click() { if (!this.disabled) return (this.onclick ?? listeners.click)?.(); }, // as in a browser
  };
}

const settle = () => new Promise((done) => { setTimeout(done, 20); });
const answer = (body) => ({ text: async () => JSON.stringify({ app: 'job-tracker', v: 1, ...body }) });
const drafts = () => Object.values(stored.drafts ?? {});

function freshPc() {
  stored = { endpoint: `https://script.google.com/macros/s/${'A'.repeat(40)}/exec`, key: 'a'.repeat(64), connected: true };
}

let opened = 0;
async function openPopup() {
  page = Object.fromEntries(idsIn(html, '\\w+').map((id) => [id, element()]));
  for (const [, id] of html.matchAll(/<\w+\b[^>]*\bid="(\w+)"[^>]*\shidden\b/g)) page[id].hidden = true;
  page.form.elements = idsIn(formHtml, 'input|select|textarea|button').map((id) => page[id]);
  await import(new URL(`popup.js?${++opened}`, EXTENSION));
  await settle();
}

async function pressSave(body) {
  reply = Promise.resolve(answer(body));
  page.form.fire('submit');
  await settle();
}

for (const code of ['limit', 'busy', 'refused', 'error']) {
  test(`an unedited entry is kept when the script answers "${code}"`, async () => {
    freshPc();
    await openPopup();
    await pressSave({ ok: false, code });
    assert.deepEqual(drafts().map((d) => [d.values.title, d.values.company]), [['Data Analyst', 'Acme']]);
  });
}

test('an entry kept after a refused save comes back with its original date', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: false, code: 'limit' });
  for (const d of drafts()) d.values.date = '2026-01-02'; // as if it was tried on an earlier day
  await openPopup();
  assert.equal(page.date.value, '2026-01-02');
});

test('undoing an edit after a refused save does not drop the entry', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: false, code: 'busy' });
  page.notes.value = 'x';
  page.form.fire('input');
  page.notes.value = '';
  page.form.fire('input');
  await settle();
  assert.equal(drafts().length, 1);
});

test('pressing Pause during a save that fails does not blank the entry', async () => {
  freshPc();
  await openPopup();
  let fail;
  reply = new Promise((_, reject) => { fail = reject; });
  page.form.fire('submit');
  await settle();
  page.pause.click();
  await settle();
  fail(new TypeError('network'));
  await settle();
  assert.deepEqual(drafts().map((d) => [d.values.title, d.values.company]), [['Data Analyst', 'Acme']]);
});

test('Pause works again once a save has finished', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: false, code: 'busy' });
  page.pause.click();
  await settle();
  assert.equal(stored.paused, true);
});

test('a confirmed save leaves nothing behind', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: true, code: 'saved' });
  assert.equal(drafts().length, 0);
  assert.equal(page.done.hidden, false);
});

test('an unedited duplicate leaves nothing behind', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: false, code: 'duplicate', date: '1 Dec 2026' });
  assert.equal(drafts().length, 0);
  assert.equal(page.again.hidden, false);
});

test('opening the popup without touching it stores nothing', async () => {
  freshPc();
  await openPopup();
  assert.equal(drafts().length, 0);
});

test('when Chrome has not shared the tab yet, the popup says what to do', async () => {
  freshPc();
  tab = { status: 'complete' }; // what Chrome really returns then: no title and no url
  await openPopup();
  tab = JOB_TAB;
  assert.equal(page.message.hidden, false);
  assert.match(page.message.textContent, /click the icon again/);
  assert.equal(drafts().length, 0);
});

test('a normal job page opens without a message', async () => {
  freshPc();
  page = undefined;
  await openPopup();
  assert.equal(page.message.textContent, '');
});

test('an error that needs the settings offers a button that opens them', async () => {
  freshPc();
  await openPopup();
  assert.equal(page.openSettings?.hidden, true);
  await pressSave({ ok: false, code: 'refused' });
  assert.equal(page.openSettings.hidden, false);
  settingsOpened = 0;
  page.openSettings.click();
  assert.equal(settingsOpened, 1);
});

test('an error that only needs another try does not send you to the settings', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: false, code: 'busy' });
  assert.equal(page.openSettings?.hidden, true);
});

test('a page you saved from says so as soon as the popup opens', async () => {
  freshPc();
  await openPopup();
  page.date.value = '2026-12-05';
  await pressSave({ ok: true, code: 'saved' });
  await openPopup();
  assert.equal(page.message.textContent, 'You already saved this page on 5 Dec 2026.');
  assert.equal(page.message.hidden, false);
  assert.equal(page.save.hidden, false);
});

test('a page you have not saved from says nothing', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: true, code: 'saved' });
  tab = { url: 'https://www.linkedin.com/jobs/view/999/', title: 'Data Analyst | Acme | LinkedIn' };
  await openPopup();
  tab = JOB_TAB;
  assert.equal(page.message.textContent, '');
});

test('a save that failed is not remembered as saved', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: false, code: 'busy' });
  assert.equal(stored.saved, undefined);
});

test('what is remembered cannot be read as a list of your jobs', async () => {
  freshPc();
  await openPopup();
  await pressSave({ ok: true, code: 'saved' });
  assert.match(JSON.stringify(stored.saved), /^\{"[0-9a-f]{64}":"\d{4}-\d\d-\d\d"\}$/);
});

test('only the latest 1000 saved pages are remembered', async () => {
  freshPc();
  stored.saved = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`old${i}`, '2026-01-01']));
  await openPopup();
  await pressSave({ ok: true, code: 'saved' });
  assert.equal(Object.keys(stored.saved).length, 1000);
  assert.equal('old0' in stored.saved, false);
});

for (const [same, message, button] of [
  ['link', 'You already saved this job on 1 Dec 2026.', 'Save it again'],
  [undefined, 'You already saved this job on 1 Dec 2026.', 'Save it again'], // a sheet that still has the older script
  ['name', 'You saved a job with the same title and company on 1 Dec 2026. If this is a different opening, save it too.', 'Save this one too'],
]) {
  test(`a duplicate found by ${same ?? 'an older script'} is explained`, async () => {
    freshPc();
    await openPopup();
    await pressSave({ ok: false, code: 'duplicate', same, date: '1 Dec 2026' });
    assert.equal(page.message.textContent, message);
    assert.equal(page.saveAgain.textContent, button);
  });
}
