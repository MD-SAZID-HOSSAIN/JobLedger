// Shared helpers for the popup and the settings page. Nothing here touches a job page.

export const STATUSES = ['Applied', 'Interview', 'Offer', 'Rejected', 'Not sent'];
export const LIMITS = { title: 200, company: 150, link: 500, location: 120, salary: 80, notes: 1000, site: 60 };
const WAIT_MS = 30000;

/** Today on this PC's calendar. toISOString() would give yesterday before 6 am in Dhaka. */
export function localDay(d = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** "2026-12-05" as "5 Dec 2026", the way the sheet shows it. */
export function readableDay(day) {
  const [year, month, date] = day.split('-').map(Number);
  return `${date} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]} ${year}`;
}

/** Removes invisible control and text-direction characters, and tidies spaces. */
export function cleanText(text, multiline = false) {
  const t = String(text ?? '').replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u061C\u200B\u200E\u200F\u2028-\u202E\u2060-\u206F\uFEFF]/g, '');
  return (multiline ? t.replace(/\t/g, ' ') : t.replace(/\s+/g, ' ')).trim();
}

function parse(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch { return null; }
}
const onSite = (u, domain) => u.hostname === domain || u.hostname.endsWith('.' + domain);

// The only parts after "?" that are kept, because some sites put the job's number there.
const JOB_ID_NAMES = new Set(['id', 'jobid', 'job_id', 'job', 'jid', 'jk', 'gh_jid', 'jobkey', 'jobno', 'req',
  'reqid', 'requisitionid', 'positionid', 'postingid', 'vacancyid', 'ashby_jid', 'jl', 'currentjobid']);

/** Trims a link to the part that identifies the job, dropping tracking and personal codes. */
export function cleanLink(url) {
  const u = parse(cleanText(url));
  if (!u) return '';
  if (onSite(u, 'linkedin.com')) {
    const id = /^\/jobs\/view\/(?:[^/]*-)?(\d+)/.exec(u.pathname)?.[1] ??
      (u.pathname.startsWith('/jobs') ? /^\d+$/.exec(u.searchParams.get('currentJobId') ?? '')?.[0] : undefined);
    if (id) return `https://www.linkedin.com/jobs/view/${id}/`;
  }
  if (/(^|\.)indeed\.[a-z.]+$/.test(u.hostname)) {
    const id = u.searchParams.get('vjk') ?? u.searchParams.get('jk');
    if (id && /^\w{1,40}$/.test(id)) return `https://${u.hostname}/viewjob?jk=${id}`;
  }
  const kept = new URLSearchParams();
  for (const [name, value] of u.searchParams) {
    if (JOB_ID_NAMES.has(name.toLowerCase()) && /^[\w-]{1,64}$/.test(value)) kept.append(name, value);
  }
  // Some sites keep the page itself after "#/".
  const route = /^#!?\/[\w\-/]+/.exec(u.hash)?.[0] ?? '';
  const query = kept.toString();
  const link = `${u.protocol}//${u.host}${u.pathname}${query ? '?' + query : ''}${route}`;
  return link.length <= LIMITS.link ? link : '';
}

/** For a link you typed yourself: kept as it is, minus any username and password. */
export function safeLink(url) {
  const u = parse(cleanText(url));
  if (!u) return '';
  u.username = u.password = '';
  return u.href.length <= LIMITS.link ? u.href : '';
}

const SITES = [['linkedin.com', 'LinkedIn'], ['bdjobs.com', 'Bdjobs'], ['nextinternbd.com', 'NextIntern'], ['glassdoor.com', 'Glassdoor'],
  ['greenhouse.io', 'Greenhouse'], ['lever.co', 'Lever'], ['ashbyhq.com', 'Ashby'], ['workable.com', 'Workable']];

export function siteName(url) {
  const u = parse(url);
  if (!u) return '';
  if (/(^|\.)indeed\.[a-z.]+$/.test(u.hostname)) return 'Indeed';
  const known = SITES.find(([domain]) => onSite(u, domain));
  return (known ? known[1] : u.hostname.replace(/^www\./, '')).slice(0, LIMITS.site);
}

/**
 * Reads job title and company from the tab's title, only where the pattern is clear.
 * Anything unclear is left blank for you, never guessed.
 */
export function parseTitle(tabTitle, url) {
  const none = { title: '', company: '' };
  const u = parse(url);
  const text = cleanText(tabTitle).replace(/^\(\d+\+?\)\s*/, ''); // "(3) ..." is a message count
  if (!u || !text) return none;
  const found = (title, company) => {
    const r = { title: cleanText(title), company: cleanText(company) };
    return r.title && r.company && r.title.length <= LIMITS.title && r.company.length <= LIMITS.company ? r : none;
  };
  let m;
  if (onSite(u, 'linkedin.com')) {
    if (!u.pathname.startsWith('/jobs')) return none;
    if ((m = /^(.+?) hiring (.+) in .+ \| LinkedIn$/.exec(text))) return found(m[2], m[1]);
    const parts = text.split(' | ');
    if (parts.length >= 3 && parts.at(-1) === 'LinkedIn') return found(parts.slice(0, -2).join(' | '), parts.at(-2));
    return none;
  }
  // With a second " : " it is unclear where the company starts, so that stays blank.
  if (onSite(u, 'bdjobs.com') && (m = /^(.+?) : (.+) \|\| Bdjobs\.com$/.exec(text)) && !m[2].includes(' : ')) return found(m[1], m[2]);
  // The same goes for a second " at " here.
  if (onSite(u, 'nextinternbd.com') && u.pathname.startsWith('/internship/') &&
      (m = /^(.+?) at (.+) \| NextIntern$/.exec(text)) && !m[2].includes(' at ')) return found(m[1], m[2]);
  if (onSite(u, 'greenhouse.io') && (m = /^Job Application for (.+) at (.+)$/.exec(text))) return found(m[1], m[2]);
  if (onSite(u, 'lever.co') && (m = /^(.+?) - (.+)$/.exec(text))) return found(m[2], m[1]);
  if (onSite(u, 'ashbyhq.com') && (m = /^(.+) @ (.+)$/.exec(text))) return found(m[1], m[2]);
  if (/job|career|vacanc|position|opening|recruit/i.test(u.hostname + u.pathname) &&
      (m = /^(.+) at ([^|–—]+?)(?:\s+[|–—-]\s+.*)?$/.exec(text))) return found(m[1], m[2]);
  return none;
}

/** Returns the first problem with an entry as { field, message }, or null when it is fine. */
export function checkEntry(e) {
  if (!e.title) return { field: 'title', message: 'Add the job title.' };
  if (!e.company) return { field: 'company', message: 'Add the company.' };
  if (!/^20\d\d-\d\d-\d\d$/.test(e.date)) return { field: 'date', message: 'Pick a date.' };
  if (e.link && !safeLink(e.link)) return { field: 'link', message: 'This link is not a normal web address, or it is too long. Fix it or clear it.' };
  return null;
}

export const isEndpoint = (url) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/.test(url);
export const isSheetLink = (url) => /^https:\/\/docs\.google\.com\/spreadsheets\/(u\/\d+\/)?d\/[\w-]{20,200}(\/[^\s]*)?$/.test(url);

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/** 256 random bits from the browser's secure generator. */
export const newKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));

/** Lets a saved page be recognised again without keeping a readable list of your jobs. */
export async function fingerprint(link) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(link))));
}

/**
 * Sends one request to your script. Always resolves to { ok, code, ... }.
 * Only the script's own exact answer counts; a Google error page never looks like success.
 */
export async function send(settings, body) {
  if (!isEndpoint(settings.endpoint ?? '') || !settings.key) return { ok: false, code: 'not_set_up' };
  let text;
  try {
    const response = await fetch(settings.endpoint, {
      method: 'POST', body: JSON.stringify({ ...body, key: settings.key }),
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT_MS),
    });
    text = await response.text();
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') return { ok: false, code: 'timeout' };
    return { ok: false, code: navigator.onLine ? 'unreachable' : 'offline' };
  }
  try {
    const a = JSON.parse(text);
    if (a && a.app === 'job-tracker' && a.v === 1 && typeof a.ok === 'boolean' && typeof a.code === 'string') return a;
  } catch { /* a web page, not our script */ }
  return { ok: false, code: 'not_script' };
}

const MESSAGES = {
  not_set_up: 'Setup is not finished. Open the settings to connect your sheet.',
  offline: 'You are offline. Your entry is kept, so press Save again when you are back online.',
  timeout: 'Google took too long to answer. Your entry is kept. Press Save again; it will not be added twice.',
  unreachable: 'Could not reach Google. Your entry is kept. Check your connection, then press Save again.',
  not_script: 'Google answered, but not your script. In the script\'s deployment, "Who has access" must be "Anyone".',
  refused: 'Your sheet did not accept the key. In the settings press "Copy key", then in the sheet choose JobLedger > Change the key.',
  no_tab: 'The tab for your applications is gone from the sheet. Bring it back with Undo, or choose JobLedger > Set up this sheet.',
  limit: 'You have saved 100 jobs today, which is the safety limit. Your entry is kept for tomorrow.',
  busy: 'The sheet is busy. Wait a moment, then press Save again.',
  error: 'The script had a problem and nothing was saved. Your entry is kept. Try again, and if it repeats, use Test connection in the settings.',
};
export function explain(answer) {
  if (answer.code === 'missing_column') return `The column "${cleanText(answer.field).slice(0, 40)}" is missing from your sheet. Put it back in the first row.`;
  if (answer.code === 'invalid') return `The sheet did not accept the ${cleanText(answer.field).slice(0, 20)}. Check it and try again.`;
  return Object.hasOwn(MESSAGES, answer.code) ? MESSAGES[answer.code] : MESSAGES.error;
}
