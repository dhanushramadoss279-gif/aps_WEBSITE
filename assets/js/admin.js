// Enquiry viewer for the APS Fabrication team. Requires ADMIN_TOKEN (sent as a Bearer token).
const API = `${(document.querySelector('meta[name="aps:api-base"]')?.content || '').replace(/\/$/, '')}/api/admin`;
const $ = (s) => document.querySelector(s);
const KEY = 'aps-admin-token';
let token = sessionStorage.getItem(KEY) || '';
let offset = 0;
const PAGE = 50;

async function call(path, opts = {}) {
  const res = await fetch(`${API}${path}`, { ...opts, headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) } });
  if (res.status === 401) throw Object.assign(new Error('The admin token is not correct.'), { auth: true });
  if (res.status === 503) throw new Error('Admin access is disabled. Set ADMIN_TOKEN (16+ characters) in the server .env and restart.');
  if (!res.ok) throw new Error(`Request failed (${res.status}).`);
  return res;
}

const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };

function card(e, statuses) {
  const c = el('article', null, `enq${e.status === 'new' ? ' is-new' : ''}`);
  const head = el('div');
  head.append(el('h2', `${e.name} — ${e.service}`), el('div', `${e.reference} · ${new Date(e.created_at).toLocaleString('en-IN')} · via ${e.source}`, 'enq__meta'));
  const side = el('div', null, 'enq__side');
  const sel = el('select');
  sel.setAttribute('aria-label', `Status of ${e.reference}`);
  statuses.forEach((s) => { const o = el('option', s); o.value = s; o.selected = s === e.status; sel.append(o); });
  sel.addEventListener('change', async () => {
    try {
      await call(`/enquiries/${e.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: sel.value }) });
      c.classList.toggle('is-new', sel.value === 'new');
    } catch (err) { $('#board-msg').textContent = err.message; }
  });
  side.append(sel);
  const dl = el('dl');
  const row = (k, v) => { if (!v) return; const dd = el('dd'); if (v instanceof Node) dd.append(v); else dd.textContent = v; dl.append(el('dt', k), dd); };
  const tel = el('a', e.phone); tel.href = `tel:${e.phone}`;
  const wa = el('a', 'WhatsApp'); wa.href = `https://wa.me/${e.phone.replace(/\D/g, '')}`; wa.target = '_blank'; wa.rel = 'noopener';
  const phone = el('span'); phone.append(tel, ' · ', wa);
  row('Phone', phone);
  if (e.email) { const m = el('a', e.email); m.href = `mailto:${e.email}`; row('Email', m); }
  row('Location', e.location);
  row('Requirements', e.description);
  row('Budget', e.budget);
  row('Contact time', e.contact_time);
  if (e.attachment) {
    const b = el('button', `${e.attachment.originalName} (${(e.attachment.size / 1024 / 1024).toFixed(1)} MB)`, 'link-btn link-btn--accent');
    b.type = 'button';
    b.addEventListener('click', () => download(`/enquiries/${e.id}/attachment`, e.attachment.originalName));
    row('Attachment', b);
  }
  c.append(head, side, dl);
  return c;
}

async function download(path, name) {
  try {
    const blob = await (await call(path)).blob();
    const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } catch (err) { $('#board-msg').textContent = err.message; }
}

async function load(append = false) {
  if (!append) offset = 0;
  const status = $('#filter-status').value;
  $('#board-msg').textContent = 'Loading…';
  try {
    const data = await (await call(`/enquiries?limit=${PAGE}&offset=${offset}${status ? `&status=${status}` : ''}`)).json();
    const sel = $('#filter-status');
    if (sel.options.length === 1) data.statuses.forEach((s) => { const o = el('option', s); o.value = s; sel.append(o); });
    if (!append) $('#list').replaceChildren();
    data.items.forEach((e) => $('#list').append(card(e, data.statuses)));
    offset += data.items.length;
    $('#count').textContent = `${data.total} enquir${data.total === 1 ? 'y' : 'ies'} in total`;
    $('#more').hidden = data.items.length < PAGE;
    $('#board-msg').textContent = data.items.length || append ? '' : 'No enquiries yet.';
    $('#login').hidden = true; $('#board').hidden = false; $('#logout').hidden = false;
  } catch (err) {
    if (err.auth) { token = ''; sessionStorage.removeItem(KEY); $('#board').hidden = true; $('#login').hidden = false; $('#login-msg').textContent = err.message; }
    else { $('#board-msg').textContent = err.message; $('#login-msg').textContent = err.message; }
  }
}

$('#login').addEventListener('submit', (e) => {
  e.preventDefault();
  token = $('#token').value.trim();
  sessionStorage.setItem(KEY, token);
  $('#login-msg').textContent = '';
  load();
});
$('#logout').addEventListener('click', () => { token = ''; sessionStorage.removeItem(KEY); location.reload(); });
$('#refresh').addEventListener('click', () => load());
$('#filter-status').addEventListener('change', () => load());
$('#more').addEventListener('click', () => load(true));
$('#export').addEventListener('click', () => download('/enquiries.csv', `aps-enquiries-${new Date().toISOString().slice(0, 10)}.csv`));
if (token) load();
