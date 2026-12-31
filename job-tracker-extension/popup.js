import { STATUSES, checkEntry, cleanLink, cleanText, explain, fingerprint, isSheetLink, localDay, parseTitle, readableDay, safeLink, send, siteName } from './lib.js';
import { load, remember, showPaused } from './state.js';

const $ = (id) => document.getElementById(id);
const INPUTS = ['title', 'company', 'status', 'date', 'link', 'location', 'salary', 'notes'];
const MAX_DRAFTS = 20;
const MAX_SAVED = 1000;
const FIX_IN_SETTINGS = ['not_set_up', 'refused', 'not_script', 'error']; // Answers whose message mentions the settings or setup

const settings = await load();
let drafts = settings.drafts ?? {};  // Entries not confirmed as saved, by their ID
let entry;                           // { id, page, auto, firstSent, tried }
let writing = Promise.resolve();     // Keeps storage writes in order

for (const s of STATUSES) $('status').add(new Option(s, s));

/* ---------- Which screen to show ---------- */

function show(name) {
  for (const id of ['setup', 'paused', 'done', 'form']) $(id).hidden = id !== name;
  $('heading').textContent = name === 'form' ? 'Save this job' : 'JobLedger';
  $('pause').hidden = name !== 'form';
  $('openSheet').hidden = name !== 'form' || !isSheetLink(settings.sheet ?? '');
}

async function start() {
  if (settings.paused) return show('paused');
  if (!settings.connected) return show('setup');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ?? '', tabTitle = cleanText(tab?.title);
  const link = cleanLink(url);
  const mine = link && Object.values(drafts).find((d) => d.page === link);
  if (mine) {
    openDraft(mine);
    say('This entry was not saved last time. Press Save to finish.');
  } else {
    fill({ status: 'Applied', date: localDay(), link, ...parseTitle(tabTitle, url) });
    entry = { id: crypto.randomUUID(), page: link, auto: read(), firstSent: null };
    if (link && !$('title').value && tabTitle) offerTabTitle(tabTitle);
    const day = link && settings.saved?.[await fingerprint(link)];
    if (day) say(`You already saved this page on ${readableDay(day)}.`);
    // Chrome can open the popup before it shares the tab, for example while a page is still loading.
    if (!url) say('Chrome has not shared this page yet. If it is a job page, close this window and click the icon again.');
  }
  showOther();
  show('form');
  focusNext();
}

function offerTabTitle(tabTitle) {
  $('hintText').textContent = `Tab title: ${tabTitle.length > 90 ? tabTitle.slice(0, 90) + '…' : tabTitle}`;
  $('hint').hidden = false;
  $('useHint').onclick = () => {
    $('title').value = tabTitle.slice(0, 200);
    $('hint').hidden = true;
    keep();
    $('title').focus();
  };
}

function focusNext() {
  ($('title').value ? ($('company').value ? $('save') : $('company')) : $('title')).focus();
}

/* ---------- The form ---------- */

function fill(values) {
  for (const id of INPUTS) $(id).value = values[id] ?? '';
  $('more').open = Boolean(values.location || values.salary || values.notes);
}

function read() {
  const values = {};
  for (const id of INPUTS) values[id] = cleanText($(id).value, id === 'notes');
  return values;
}

/** Keeps an entry you edited or tried to save on this PC until it is saved. An untouched one leaves no trace. */
function keep() {
  const values = read();
  if (entry.firstSent || entry.tried || JSON.stringify(values) !== JSON.stringify(entry.auto)) {
    delete drafts[entry.id];
    drafts[entry.id] = { ...entry, values };
    const ids = Object.keys(drafts);
    for (const id of ids.slice(0, Math.max(0, ids.length - MAX_DRAFTS))) delete drafts[id];
  } else {
    delete drafts[entry.id];
  }
  return writeDrafts();
}

function forget(id) {
  delete drafts[id];
  return writeDrafts();
}

/** Notes that this page was saved, so the popup can say so next time. The sheet still makes the real check. */
async function rememberSaved(day) {
  if (!entry.page) return;
  const id = await fingerprint(entry.page);
  const { [id]: _, ...others } = settings.saved ?? {};
  settings.saved = Object.fromEntries([...Object.entries(others), [id, day]].slice(-MAX_SAVED));
  await remember({ saved: settings.saved });
}

function writeDrafts() {
  const copy = structuredClone(drafts);
  writing = writing.then(() => remember({ drafts: copy }));
  return writing;
}

function openDraft({ values, ...rest }) {
  entry = rest;
  fill(values);
  $('hint').hidden = true;
}

function showOther() {
  const other = Object.values(drafts).filter((d) => d.id !== entry.id).at(-1);
  $('other').hidden = !other;
  if (!other) return;
  $('otherName').textContent = [other.values.title, other.values.company].filter(Boolean).join(', ') || 'an entry without a name';
  $('otherOpen').onclick = () => { openDraft(other); calm(); showOther(); focusNext(); };
  $('otherDrop').onclick = () => { forget(other.id); showOther(); };
}

/* ---------- Messages ---------- */

function say(text, bad = false) {
  $('message').textContent = text;
  $('message').classList.toggle('bad', bad);
  $('message').hidden = false;
}

function calm() {
  $('message').hidden = true;
  $('openSettings').hidden = true;
  $('again').hidden = true;
  $('save').hidden = false;
  for (const id of INPUTS) $(id).removeAttribute('aria-invalid');
}

function lock(on) {
  for (const el of $('form').elements) el.disabled = on;
  $('pause').disabled = on; // Pausing clears the form, which would blank the entry being saved.
  $('save').textContent = on ? 'Saving…' : 'Save';
}

/* ---------- Saving ---------- */

let saving = false;
async function save(force = false) {
  if (saving) return;
  saving = true;
  try { await trySave(force); } finally { saving = false; }
}

async function trySave(force) {
  calm();
  const values = read();
  const problem = checkEntry(values);
  if (problem) {
    say(problem.message, true);
    $(problem.field).setAttribute('aria-invalid', 'true');
    $(problem.field).focus();
    return;
  }
  // A link you changed yourself is respected; an untouched one is already trimmed.
  values.link = values.link === entry.auto.link ? values.link : safeLink(values.link);
  const sent = JSON.stringify(values);
  entry.firstSent ??= sent;
  entry.tried = true;
  lock(true);
  await keep(); // Stored before sending, so closing the popup now loses nothing.
  const slow = setTimeout(() => say('Still working. Google can be slow the first time.'), 6000);
  const answer = await send(settings, { action: 'save', force, entry: { id: entry.id, site: siteName(values.link), ...values } });
  clearTimeout(slow);
  lock(false);
  calm();

  if (answer.ok && answer.code === 'saved') {
    const changed = answer.repeat && entry.firstSent !== sent;
    await forget(entry.id);
    $('doneText').textContent = `${values.title}, ${values.company}`;
    $('doneNote').textContent = 'It had already been saved the first time, so your later changes were not added. Make them in the sheet.';
    $('doneNote').hidden = !changed;
    $('doneSheet').hidden = !isSheetLink(settings.sheet ?? '');
    show('done');
    if (!$('doneSheet').hidden) $('doneSheet').focus();
    await rememberSaved(values.date);
    return;
  }
  // The script itself said "not saved", so a later save is a first save again.
  if (!['timeout', 'unreachable', 'offline', 'not_script'].includes(answer.code)) entry.firstSent = null;
  if (answer.code === 'duplicate') entry.tried = false; // Already in the sheet, so there is nothing to keep.
  await keep();
  if (answer.code === 'duplicate') {
    const day = cleanText(answer.date).slice(0, 40) || 'an earlier day';
    const maybe = answer.same === 'name'; // Another link, so it may be a different opening.
    say(maybe ? `You saved a job with the same title and company on ${day}. If this is a different opening, save it too.` : `You already saved this job on ${day}.`);
    $('saveAgain').textContent = maybe ? 'Save this one too' : 'Save it again';
    $('save').hidden = true;
    $('again').hidden = false;
    $('cancelAgain').focus();
  } else {
    say(explain(answer), true);
    $('openSettings').hidden = !FIX_IN_SETTINGS.includes(answer.code);
    $('save').focus();
  }
}

/* ---------- Buttons ---------- */

$('form').addEventListener('submit', (event) => { event.preventDefault(); if (!$('save').hidden && !$('save').disabled) save(); });
$('form').addEventListener('input', () => { calm(); keep(); });
$('saveAgain').addEventListener('click', () => save(true));
$('cancelAgain').addEventListener('click', () => { calm(); forget(entry.id); $('save').focus(); });
for (const id of ['goSettings', 'openSettings']) $(id).addEventListener('click', () => chrome.runtime.openOptionsPage());
for (const id of ['openSheet', 'doneSheet']) {
  $(id).addEventListener('click', () => { if (isSheetLink(settings.sheet ?? '')) chrome.tabs.create({ url: settings.sheet }); });
}
async function setPaused(paused) {
  settings.paused = paused;
  await remember({ paused });
  showPaused(paused);
}
$('pause').addEventListener('click', async () => { await setPaused(true); fill({}); show('paused'); $('resume').focus(); });
$('resume').addEventListener('click', async () => { await setPaused(false); start(); });

start();
