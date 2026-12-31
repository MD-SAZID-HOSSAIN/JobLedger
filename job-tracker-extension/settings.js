import { cleanText, explain, isEndpoint, isSheetLink, newKey, send } from './lib.js';
import { load, lockStorage, remember } from './state.js';
import sheetScript from './sheet-script.js';

const $ = (id) => document.getElementById(id);
await lockStorage();
const settings = await load();
if (!settings.key) await change({ key: newKey(), connected: false });

async function change(values) {
  Object.assign(settings, values);
  await remember(values);
  showState();
}

/** Another settings tab may have made a new key since this one was opened. */
async function latest() {
  return Object.assign(settings, await load());
}

function showState() {
  $('state').textContent = settings.connected ? 'Connected. You can close this page and start saving jobs.' : 'Not connected yet.';
  $('state').classList.toggle('good', Boolean(settings.connected));
}

function note(id, text, kind = '') {
  $(id).textContent = text;
  $(id).className = `message ${kind}`;
  $(id).hidden = !text;
}

async function copy(text, id, message) {
  try {
    await navigator.clipboard.writeText(text);
    $(id).textContent = message;
  } catch {
    $(id).textContent = 'Chrome did not allow copying. Click the button once more.';
  }
}

$('sheet').value = settings.sheet ?? '';
$('endpoint').value = settings.endpoint ?? '';
showState();

$('newSheet').addEventListener('click', () => chrome.tabs.create({ url: 'https://sheets.new' }));
$('copyScript').addEventListener('click', () => copy(sheetScript, 'copyScriptNote', 'Copied. Paste it in Apps Script.'));
$('copyKey').addEventListener('click', async () => copy((await latest()).key, 'copyKeyNote', 'Copied. Paste it only in your own sheet.'));

$('sheet').addEventListener('input', () => {
  const link = cleanText($('sheet').value);
  const good = isSheetLink(link);
  note('sheetNote', !link || good ? '' : 'This is not a Google Sheets link. It should start with https://docs.google.com/spreadsheets/d/', 'bad');
  change({ sheet: good ? link : '' });
});

$('endpoint').addEventListener('input', () => {
  const url = cleanText($('endpoint').value);
  const good = isEndpoint(url);
  let help = 'This is not a web app URL. It should start with https://script.google.com/macros/s/ and end with /exec';
  if (/\/dev$/.test(url)) help = 'This is the test address. Use the Web app URL that ends with /exec';
  if (isSheetLink(url)) help = 'This is your sheet\'s link. It belongs in step 1.';
  note('endpointNote', !url || good ? '' : help, 'bad');
  if ((good ? url : '') !== (settings.endpoint ?? '')) change({ endpoint: good ? url : '', connected: false, saved: {} }); // It may be another sheet.
});

$('test').addEventListener('click', async () => {
  if (!settings.endpoint) {
    note('testNote', 'Paste the Web app URL in step 4 first.', 'bad');
    $('endpoint').focus();
    return;
  }
  $('test').disabled = true;
  note('testNote', 'Testing. This can take a few seconds.');
  const answer = await send(await latest(), { action: 'test' });
  $('test').disabled = false;
  const good = answer.ok && answer.code === 'connected';
  await change({ connected: good });
  note('testNote', good ? 'It works. Open a job page and click the JobLedger icon.' : testHelp(answer), good ? 'good' : 'bad');
});

function testHelp(answer) {
  if (answer.code === 'offline') return 'You are offline. Connect to the internet and test again.';
  if (answer.code === 'timeout') return 'Google took too long to answer. Test again in a moment.';
  if (answer.code === 'unreachable') return 'Could not reach the script. Check your connection and the Web app URL in step 4.';
  if (answer.code === 'refused') return 'The key does not match. Press "Copy key" in step 3, then in the sheet choose JobLedger, then Change the key.';
  if (answer.code === 'no_tab') return 'The sheet is not set up. In the sheet choose JobLedger, then Set up this sheet.';
  if (answer.code === 'error') return 'The script could not open the sheet. Do step 3 again and allow the permission, then test again.';
  return explain(answer);
}

let sure = false;
$('newKey').addEventListener('click', async () => {
  if (!sure) {
    sure = true;
    $('newKey').textContent = 'Yes, make a new key';
    $('newKeyNote').textContent = 'Saving stops until you give the sheet the new key.';
    return;
  }
  sure = false;
  $('newKey').textContent = 'Make a new key';
  await change({ key: newKey(), connected: false });
  $('newKeyNote').textContent = 'New key made. Press "Copy key" in step 3, in the sheet choose JobLedger, then Change the key. Then test again.';
});

const command = (await chrome.commands.getAll()).find((c) => c.name === '_execute_action');
$('keys').textContent = command?.shortcut || 'a shortcut you choose at chrome://extensions/shortcuts';
