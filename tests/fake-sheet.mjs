// A small stand-in for Google Sheets, enough to run the real sheet script without Google.
// It cannot prove how Google itself treats formulas or permissions. Test those in a real sheet.
import vm from 'node:vm';
import crypto from 'node:crypto';
import script from '../job-tracker-extension/sheet-script.js';

const DHAKA = 6 * 3600e3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const inDhaka = (date) => new Date(date.getTime() + DHAKA);

function shown(value) {
  if (value === undefined) return '';
  if (typeof value === 'string') return value;
  const d = inDhaka(value);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

class Tab {
  cells = new Map();
  rules = [];
  constructor(name, id) { this.name = name; this.id = id; }
  getSheetId() { return this.id; }
  getName() { return this.name; }
  getMaxRows() { return 5000; }
  setFrozenRows() {}
  hideColumns() {}
  getConditionalFormatRules() { return this.rules; }
  setConditionalFormatRules(rules) { this.rules = rules; }
  last(i) { return Math.max(0, ...[...this.cells.keys()].map((k) => Number(k.split(',')[i]))); }
  getLastRow() { return this.last(0); }
  getLastColumn() { return this.last(1); }
  getRange(row, column, height = 1, width = 1) {
    const { cells } = this;
    const put = (r, c, v) => cells.set(`${r},${c}`, typeof v === 'string' ? v.replace(/^'/, '') : v);
    const range = {
      setValue(v) { put(row, column, v); return range; },
      setValues(rows) { rows.forEach((vs, i) => vs.forEach((v, j) => put(row + i, column + j, v))); return range; },
      getDisplayValues: () => Array.from({ length: height }, (_, i) => Array.from({ length: width }, (_, j) => shown(cells.get(`${row + i},${column + j}`)))),
      getDisplayValue: () => shown(cells.get(`${row},${column}`)),
      getFormula: () => '',
      clearContent() { cells.delete(`${row},${column}`); return range; },
    };
    for (const name of ['setFontWeight', 'setBackground', 'setNumberFormat', 'setDataValidation']) range[name] = () => range;
    return range;
  }
}

/** A builder whose every method returns itself, for rules this stand-in does not need to understand. */
const builder = () => new Proxy({}, { get: (_, name) => (name === 'build' ? () => ({ getBooleanCondition: () => null }) : builder) });

export function makeSheet(key) {
  const props = {};
  const tabs = [new Tab('Sheet1', 0)];
  const book = {
    setSpreadsheetTimeZone() {}, getSpreadsheetTimeZone: () => 'Asia/Dhaka', getSheets: () => tabs,
    getSheetByName: (name) => tabs.find((t) => t.name === name) ?? null,
    insertSheet(name) { tabs.push(new Tab(name, 77)); return tabs.at(-1); },
  };
  const ui = { alert() {}, ButtonSet: {}, Button: { OK: 1 }, prompt: () => ({ getSelectedButton: () => 1, getResponseText: () => key }) };
  const google = vm.createContext({
    SpreadsheetApp: { getUi: () => ui, getActiveSpreadsheet: () => book, flush() {}, newDataValidation: builder, newConditionalFormatRule: builder },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty(k, v) { props[k] = v; }, deleteProperty(k) { delete props[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: {}, createTextOutput: (text) => ({ text, setMimeType() { return this; } }) },
    Utilities: {
      DigestAlgorithm: {}, computeDigest: (_, text) => [...new Int8Array(crypto.createHash('sha256').update(text).digest())],
      formatDate: (date) => inDhaka(date).toISOString().slice(0, 10), parseDate: (text) => new Date(`${text.replace(' ', 'T')}:00+06:00`),
    },
  });
  vm.runInContext(script, google);
  google.setUpSheet();
  return {
    post: (body) => JSON.parse(google.doPost({ postData: { contents: JSON.stringify(body) } }).text),
    rows: () => { const t = tabs[1]; return t.getLastRow() < 2 ? [] : t.getRange(2, 1, t.getLastRow() - 1, 10).getDisplayValues(); },
  };
}
