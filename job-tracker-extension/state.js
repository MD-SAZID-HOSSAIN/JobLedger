// What is remembered on this PC, and the toolbar icon that shows whether saving is paused.
const store = chrome.storage.local;

export const lockStorage = () => store.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
export const load = () => store.get(['endpoint', 'key', 'sheet', 'connected', 'paused', 'drafts', 'saved']);
export const remember = (values) => store.set(values);

export function showPaused(paused) {
  const kind = paused ? 'off' : 'on';
  chrome.action.setIcon({ path: { 16: `icons/${kind}16.png`, 32: `icons/${kind}32.png`, 48: `icons/${kind}48.png` } });
  chrome.action.setTitle({ title: paused ? 'JobLedger is paused' : 'Save this job' });
}
