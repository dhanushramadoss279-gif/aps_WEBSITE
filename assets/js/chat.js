// APS Fabrication — enquiry assistant widget.
// Talks to POST /api/chat; the AI provider and its API key live only on the server.
const API_BASE = (document.querySelector('meta[name="aps:api-base"]')?.content || '').replace(/\/$/, '');
const STORE = 'aps-chat-v2';
const PHONE = '+91 98452 53244';
const WA = 'https://wa.me/919845253244';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const mobile = matchMedia('(max-width: 600px)');

const L = {
  en: {
    offline: `I can't reach our assistant right now. Please try again in a moment, or call ${PHONE} / message us on WhatsApp.`,
    busy: 'You are sending messages too quickly. Please wait a minute and try again, or contact us on WhatsApp.',
    call: 'Call us', wa: 'WhatsApp us', maps: 'Open in Google Maps',
    submitted: 'Enquiry submitted', ref: 'Reference',
  },
};
const WELCOME = {
  text: 'Hello! I’m the APS Fabrication assistant. Ask me about our railings, gates, roofing, shutters and grills, our contact details and hours — or request a quote.',
  suggestions: ['Our services', 'Request a quote', 'Contact details', 'Business hours'],
};

/* ---------- state ---------- */
let state = { sessionId: '', messages: [], open: false, teased: false };
try { Object.assign(state, JSON.parse(sessionStorage.getItem(STORE) || '{}')); } catch { /* ignore */ }
const save = () => { try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch { /* storage full/blocked */ } };
let lang = 'en';
let busy = false;

/* ---------- DOM ---------- */
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); const u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); u.setAttribute('href', `#${id}`); s.append(u); s.setAttribute('aria-hidden', 'true'); return s; };

const fab = el('button', 'chat-fab');
fab.type = 'button';
fab.setAttribute('aria-controls', 'chat-panel');
fab.setAttribute('aria-expanded', 'false');
fab.setAttribute('aria-label', 'Open chat assistant');
fab.innerHTML = '<span class="chat-fab__ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8.5 9.5h7M8.5 12.5h4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></span><span class="chat-fab__label">Ask APS</span>';

const teaser = el('button', 'chat-teaser');
teaser.type = 'button';
teaser.innerHTML = '<b>Need a quote?</b><span>Ask our assistant — it only takes a minute</span>';

const panel = el('section', 'chat');
panel.id = 'chat-panel';
panel.setAttribute('role', 'dialog');
panel.setAttribute('aria-labelledby', 'chat-title');
panel.hidden = true;
panel.innerHTML = `
  <header class="chat__head">
    <img class="chat__avatar" src="/assets/images/aps-logo.png" alt="" width="280" height="226">
    <div class="chat__id"><h2 id="chat-title">APS Assistant</h2><p><i></i>Online · Typically replies instantly</p></div>
    <button type="button" class="chat__icon-btn" data-act="reset" aria-label="Start a new conversation" title="New conversation"><svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <button type="button" class="chat__icon-btn" data-act="close" aria-label="Close chat"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
  </header>
  <div class="chat__log" role="log" aria-live="polite" aria-relevant="additions"></div>
  <form class="chat__form" novalidate>
    <label class="sr-only" for="chat-input">Type your message</label>
    <textarea id="chat-input" rows="1" maxlength="1000" placeholder="Type your message…" autocomplete="off"></textarea>
    <button type="submit" class="chat__send" aria-label="Send message"><svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
  </form>
  <p class="chat__note">Automated assistant — details are confirmed by our team. Prices are quoted per project.</p>`;

document.body.append(teaser, fab, panel);
const log = panel.querySelector('.chat__log');
const form = panel.querySelector('.chat__form');
const input = panel.querySelector('#chat-input');
const sendBtn = panel.querySelector('.chat__send');

/* ---------- rendering ---------- */
// Turn URLs, emails and phone numbers into links; everything else stays plain text (no HTML injection).
const LINK_RE = /(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"])|([\w.+-]+@[\w-]+\.[\w.-]+[a-z])|(\+?\d[\d\s-]{8,}\d)/gi;
function richText(target, text) {
  for (const line of String(text).split('\n').entries()) {
    const [i, str] = line;
    if (i) target.append(document.createElement('br'));
    let last = 0;
    for (const m of str.matchAll(LINK_RE)) {
      if (m.index > last) target.append(str.slice(last, m.index));
      const a = document.createElement('a');
      if (m[1]) { a.href = m[1]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m[1].replace(/^https?:\/\/(www\.)?/, '').replace(/\?.*$/, '').slice(0, 40) + (m[1].length > 48 ? '…' : ''); }
      else if (m[2]) { a.href = `mailto:${m[2]}`; a.textContent = m[2]; }
      else { const digits = m[3].replace(/[^\d+]/g, ''); if (digits.replace('+', '').length < 10) { target.append(m[0]); last = m.index + m[0].length; continue; } a.href = `tel:${digits}`; a.textContent = m[3]; }
      target.append(a);
      last = m.index + m[0].length;
    }
    if (last < str.length) target.append(str.slice(last));
  }
}

function actionLink(href, label, iconId, cls = '') {
  const a = el('a', `chat__action ${cls}`);
  a.href = href;
  if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; }
  if (iconId) a.append(icon(iconId));
  a.append(el('span', '', label));
  return a;
}

function renderMessage(m, { animate = true } = {}) {
  const t = L.en;
  const row = el('div', `chat__msg chat__msg--${m.role}${animate && !reduceMotion.matches ? ' is-new' : ''}`);
  const bubble = el('div', 'chat__bubble');
  if (m.role === 'bot') richText(bubble, m.text); else bubble.textContent = m.text;
  row.append(bubble);

  if (m.enquiry?.reference) {
    const card = el('div', 'chat__card');
    card.append(icon('i-check'));
    const txt = el('div');
    txt.append(el('b', '', t.submitted), el('span', '', `${t.ref}: ${m.enquiry.reference}`));
    card.append(txt);
    row.append(card);
  }
  const acts = [];
  if (m.whatsapp) acts.push(actionLink(m.whatsapp, t.wa, 'i-wa', 'chat__action--wa'));
  if (m.maps) acts.push(actionLink(m.maps, t.maps, 'i-pin'));
  if (m.error) acts.push(actionLink('tel:+919845253244', t.call, 'i-phone'));
  if (acts.length) { const wrap = el('div', 'chat__actions'); wrap.append(...acts); row.append(wrap); }

  if (m.suggestions?.length) {
    const chips = el('div', 'chat__chips');
    for (const s of m.suggestions) {
      const b = el('button', 'chat__chip', s);
      b.type = 'button';
      b.addEventListener('click', () => send(s));
      chips.append(b);
    }
    row.append(chips);
  }
  log.append(row);
}

function clearOldChips() { log.querySelectorAll('.chat__chips').forEach((c) => c.remove()); }
function scrollDown() { log.scrollTo({ top: log.scrollHeight, behavior: reduceMotion.matches ? 'auto' : 'smooth' }); }

function renderAll() {
  log.replaceChildren();
  renderMessage({ role: 'bot', ...WELCOME }, { animate: false });
  state.messages.forEach((m) => renderMessage(m, { animate: false }));
  if (state.messages.length) clearOldChips();
  const last = state.messages.at(-1);
  if (last?.role === 'bot' && last.suggestions?.length) { log.lastElementChild.remove(); renderMessage(last, { animate: false }); }
  scrollDown();
}

let typingEl = null;
function typing(on) {
  if (on && !typingEl) {
    typingEl = el('div', 'chat__msg chat__msg--bot chat__typing');
    typingEl.setAttribute('aria-label', 'Assistant is typing');
    typingEl.innerHTML = '<div class="chat__bubble"><i></i><i></i><i></i></div>';
    log.append(typingEl); scrollDown();
  } else if (!on && typingEl) { typingEl.remove(); typingEl = null; }
}

/* ---------- open / close ---------- */
function setOpen(open, { focus = true } = {}) {
  state.open = open; save();
  fab.setAttribute('aria-expanded', String(open));
  fab.setAttribute('aria-label', open ? 'Close chat assistant' : 'Open chat assistant');
  document.documentElement.classList.toggle('chat-open', open);
  teaser.classList.remove('is-visible');
  if (open) {
    panel.hidden = false;
    requestAnimationFrame(() => panel.classList.add('is-open'));
    if (!log.childElementCount) renderAll();
    scrollDown();
    if (focus) setTimeout(() => input.focus({ preventScroll: true }), reduceMotion.matches ? 0 : 250);
  } else {
    panel.classList.remove('is-open');
    setTimeout(() => { if (!state.open) panel.hidden = true; }, reduceMotion.matches ? 0 : 380);
    if (focus) fab.focus({ preventScroll: true });
  }
}
fab.addEventListener('click', () => setOpen(!state.open));
teaser.addEventListener('click', () => setOpen(true));
panel.querySelector('[data-act="close"]').addEventListener('click', () => setOpen(false));
panel.querySelector('[data-act="reset"]').addEventListener('click', () => {
  state.messages = []; state.sessionId = ''; save(); renderAll(); input.focus();
});
panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });

/* ---------- sending ---------- */
function autosize() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 120)}px`; }
input.addEventListener('input', autosize);
input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
});
form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });

function push(m) { state.messages.push(m); if (state.messages.length > 120) state.messages.splice(0, state.messages.length - 120); save(); clearOldChips(); renderMessage(m); scrollDown(); }

async function send(raw) {
  const text = String(raw || '').trim().slice(0, 1000);
  if (!text || busy) return;
  input.value = ''; autosize();
  push({ role: 'user', text });
  busy = true; sendBtn.disabled = true;
  const started = performance.now();
  typing(true);
  let msg;
  try {
    const res = await fetch(`${API_BASE}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: state.sessionId, message: text }),
      signal: AbortSignal.timeout(60000),
    });
    let data = {};
    try { data = await res.json(); } catch { /* not JSON */ }
    if (res.ok && data.ok && data.reply) {
      state.sessionId = data.sessionId || state.sessionId;
            msg = { role: 'bot', lang, text: data.reply, suggestions: data.suggestions, enquiry: data.enquiry, whatsapp: data.whatsapp, maps: data.maps, error: !!data.error };
    } else if (res.status === 429) {
      msg = { role: 'bot', lang, text: L.en.busy, whatsapp: WA, error: true };
    } else {
      msg = { role: 'bot', lang, text: L.en.offline, whatsapp: WA, error: true };
    }
  } catch {
    msg = { role: 'bot', lang, text: L.en.offline, whatsapp: WA, error: true };
  }
  const wait = Math.max(0, 450 - (performance.now() - started));
  setTimeout(() => {
    typing(false);
    push(msg);
    busy = false; sendBtn.disabled = false;
    if (!mobile.matches) input.focus({ preventScroll: true });
  }, wait);
}

/* ---------- init ---------- */
if (state.open && !mobile.matches) setOpen(true, { focus: false });
if (!state.teased && !state.messages.length) {
  setTimeout(() => {
    if (state.open || state.teased) return;
    state.teased = true; save();
    teaser.classList.add('is-visible');
    setTimeout(() => teaser.classList.remove('is-visible'), 9000);
  }, 9000);
}
// Let other parts of the page open the chat (e.g. links with data-open-chat).
document.addEventListener('click', (e) => { if (e.target.closest('[data-open-chat]')) { e.preventDefault(); setOpen(true); } });
