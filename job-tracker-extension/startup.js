// Runs for a moment when Chrome starts or the extension is installed, then stops.
// Chrome can forget a changed icon on restart, so a paused extension is shown as paused again.
import { load, lockStorage, showPaused } from './state.js';

async function prepare() {
  await lockStorage();
  showPaused(Boolean((await load()).paused));
}
chrome.runtime.onStartup.addListener(prepare);
chrome.runtime.onInstalled.addListener(({ reason }) => {
  prepare();
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
