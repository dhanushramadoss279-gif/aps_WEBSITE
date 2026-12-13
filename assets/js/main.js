// APS Fabrication — site interactions (vanilla JS, no dependencies)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
root.classList.add('js');

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const desktop = matchMedia('(min-width: 1025px)');
export const API_BASE = (document.querySelector('meta[name="aps:api-base"]')?.content || '').replace(/\/$/, '');
const WA_NUMBER = '919845253244';

/* ---------------- header ---------------- */
const header = $('.site-header');
const burger = $('#burger');
const mmenu = $('#mobile-menu');
let lastY = scrollY;

function onScrollHeader() {
  const y = scrollY;
  header.classList.toggle('is-scrolled', y > 40);
  const menuOpen = root.classList.contains('menu-open');
  header.classList.toggle('is-hidden', !menuOpen && y > 640 && y > lastY + 4);
  if (y < lastY - 4 || y < 640) header.classList.remove('is-hidden');
  lastY = y;
}

function setMenu(open) {
  root.classList.toggle('menu-open', open);
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  if (open) {
    mmenu.hidden = false;
    $('#main').inert = true;
    requestAnimationFrame(() => $('a', mmenu)?.focus({ preventScroll: true }));
  } else {
    $('#main').inert = false;
    setTimeout(() => { if (!root.classList.contains('menu-open')) mmenu.hidden = true; }, 700);
  }
}
burger.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
$$('a', mmenu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('menu-open')) { setMenu(false); burger.focus(); } });
desktop.addEventListener('change', (e) => e.matches && setMenu(false));

// animated nav indicator + scroll spy
const navList = $('.nav__links');
const indicator = $('.nav__indicator');
const navLinks = $$('[data-nav]');
let activeLink = null;
function moveIndicator(link) {
  if (!link) { indicator.style.opacity = 0; return; }
  const a = link.getBoundingClientRect(), p = navList.getBoundingClientRect();
  indicator.style.width = `${a.width - 28}px`;
  indicator.style.transform = `translateX(${a.left - p.left + 14}px)`;
  indicator.style.opacity = 1;
}
navLinks.forEach((l) => {
  l.addEventListener('mouseenter', () => moveIndicator(l));
  l.addEventListener('focus', () => moveIndicator(l));
});
navList.addEventListener('mouseleave', () => moveIndicator(activeLink));
const spyMap = { home: 'home', about: 'about', services: 'services', projects: 'projects', why: 'services', process: 'process', quote: 'contact', contact: 'contact' };
const spy = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const id = spyMap[e.target.id];
    activeLink = navLinks.find((l) => l.getAttribute('href') === `#${id}`) || null;
    navLinks.forEach((l) => l.classList.toggle('is-active', l === activeLink));
    if (activeLink) activeLink.setAttribute('aria-current', 'true');
    navLinks.filter((l) => l !== activeLink).forEach((l) => l.removeAttribute('aria-current'));
    moveIndicator(activeLink);
  }
}, { rootMargin: '-45% 0px -50% 0px' });
Object.keys(spyMap).forEach((id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
addEventListener('resize', () => moveIndicator(activeLink), { passive: true });
document.fonts?.ready.then(() => moveIndicator(activeLink));

/* ---------------- reveal on scroll ---------------- */
function splitWords(el) {
  let i = 0;
  const wrap = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(' '); return; }
          const outer = document.createElement('span'); outer.className = 'rl';
          const inner = document.createElement('span'); inner.textContent = part; inner.style.setProperty('--i', i++);
          outer.append(inner); frag.append(outer);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === 1) {
        const outer = document.createElement('span'); outer.className = 'rl';
        const inner = document.createElement('span'); inner.style.setProperty('--i', i++);
        child.replaceWith(outer); inner.append(child); outer.append(inner);
      }
    }
  };
  el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
  wrap(el);
  $$('.rl', el).forEach((s) => s.setAttribute('aria-hidden', 'true'));
}
$$('[data-reveal="lines"]').forEach(splitWords);
$$('[data-reveal="rise"]').forEach((el) => {
  const sibs = [...el.parentElement.children].filter((c) => c.matches('[data-reveal="rise"]'));
  el.style.setProperty('--i', sibs.indexOf(el));
});
// A fully clipped element never "intersects" (IntersectionObserver honours clip-path),
// so clip reveals are triggered by their parent instead.
const revealTargets = new Map();
const revealer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    (revealTargets.get(e.target) || []).forEach((el) => el.classList.add('is-in'));
    revealer.unobserve(e.target);
  }
}, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
$$('[data-reveal]').forEach((el) => {
  const watch = el.dataset.reveal === 'clip' ? el.parentElement : el;
  revealTargets.set(watch, [...(revealTargets.get(watch) || []), el]);
  revealer.observe(watch);
});

/* ---------------- counters ---------------- */
const counters = $$('[data-count]');
counters.forEach((el) => {
  if (el.dataset.since) el.dataset.count = String(new Date().getFullYear() - Number(el.dataset.since));
  el.textContent = el.dataset.count;
});
const countIO = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    countIO.unobserve(e.target);
    const el = e.target, end = Number(el.dataset.count);
    if (reduceMotion.matches) continue;
    const t0 = performance.now(), dur = 1600;
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = Math.round(end * (1 - Math.pow(1 - p, 4)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}, { threshold: 0.6 });
counters.forEach((c) => countIO.observe(c));

/* ---------------- hero ---------------- */
const slides = $$('.hero__slides img');
const capTitle = $('.hero__cap-title');
const capCount = $('.hero__count b');
const bar = $('.hero__progress i');
const SLIDE_MS = 5000;
let slideIdx = 0, slideTimer = null, heroVisible = true;
root.style.setProperty('--slide', `${SLIDE_MS}ms`);
const titleOf = (img) => img.alt.replace(/ by APS Fabrication$/, '');
function showSlide(i) {
  slides[slideIdx].classList.remove('is-active');
  slideIdx = (i + slides.length) % slides.length;
  const img = slides[slideIdx];
  img.loading = 'eager';
  img.classList.add('is-active');
  capTitle.textContent = titleOf(img);
  capCount.textContent = String(slideIdx + 1).padStart(2, '0');
  bar.classList.remove('is-running'); void bar.offsetWidth; bar.classList.add('is-running');
}
function runSlides() {
  clearInterval(slideTimer);
  if (reduceMotion.matches || !heroVisible || document.hidden || !slides.length) { bar?.classList.remove('is-running'); return; }
  bar.classList.remove('is-running'); void bar.offsetWidth; bar.classList.add('is-running');
  slideTimer = setInterval(() => showSlide(slideIdx + 1), SLIDE_MS);
}
if (slides.length) {
  capTitle.textContent = titleOf(slides[0]);
  new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; runSlides(); }).observe($('.hero'));
  document.addEventListener('visibilitychange', runSlides);
}
$$('.hero [data-reveal]').forEach((el) => el.classList.add('is-in'));

// parallax
const parallax = $$('[data-parallax]');
let ticking = false;
function onScrollFx() {
  ticking = false;
  const y = scrollY;
  if (!reduceMotion.matches && y < innerHeight * 1.2) {
    parallax.forEach((el) => { el.style.transform = `translate3d(0, ${y * Number(el.dataset.parallax)}px, 0)`; });
  }
  updateTimeline();
  updateToTop(y);
}

/* ---------------- services ---------------- */
const svcItems = $$('.svc__item');
const stageEls = $$('.svc__frame > [data-for]');
const stageNo = $('.svc__stage-no');
// Load the (initially invisible) service images just before the section scrolls in, so swaps never flash empty.
const svcPreload = new IntersectionObserver(([e]) => {
  if (!e.isIntersecting) return;
  $$('.svc__frame img, .svc__thumb img').forEach((img) => { img.loading = 'eager'; });
  svcPreload.disconnect();
}, { rootMargin: '800px 0px' });
svcPreload.observe($('#services'));
function activateService(id, { scroll = false } = {}) {
  svcItems.forEach((it, i) => {
    const on = it.dataset.service === id;
    it.classList.toggle('is-active', on);
    $('.svc__head', it).setAttribute('aria-expanded', String(on));
    if (on && stageNo) stageNo.textContent = String(i + 1).padStart(2, '0');
  });
  stageEls.forEach((el) => el.classList.toggle('is-active', el.dataset.for === id));
  if (scroll) $(`.svc__item[data-service="${id}"]`)?.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
}
svcItems.forEach((it) => {
  const head = $('.svc__head', it);
  head.addEventListener('click', () => {
    const isOn = it.classList.contains('is-active');
    if (isOn && !desktop.matches) { it.classList.remove('is-active'); head.setAttribute('aria-expanded', 'false'); return; }
    activateService(it.dataset.service);
  });
  it.addEventListener('mouseenter', () => { if (desktop.matches && finePointer.matches) activateService(it.dataset.service); });
});
$$('[data-open-service]').forEach((a) => a.addEventListener('click', () => activateService(a.dataset.openService)));

/* ---------------- quote prefill ---------------- */
const form = $('#quote-form');
function prefillQuote(service, note) {
  const sel = $('#q-service');
  if (service && [...sel.options].some((o) => o.value === service)) sel.value = service;
  const desc = $('#q-description');
  if (note && !desc.value.trim()) desc.value = note;
  showForm();
  setTimeout(() => $('#q-name').focus({ preventScroll: true }), reduceMotion.matches ? 0 : 900);
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-quote]');
  if (!a || !a.dataset.quote) return;
  prefillQuote(a.dataset.quote);
});

/* ---------------- service detail modal ---------------- */
const svcModal = $('#service-modal');
const SERVICE_INFO = {
  railings: { no: '01', name: 'Railings', match: (g) => g.cat === 'railings' },
  gates: { no: '02', name: 'Gates', match: (g) => g.cat === 'gates' },
  roofing: { no: '03', name: 'Roofing', match: (g) => g.cat === 'roofing' },
  'rolling-shutters': { no: '04', name: 'Rolling Shutters', match: () => false },
  'window-grills': { no: '05', name: 'Window Grills', match: (g) => /grill|laser cutting/i.test(g.title) },
  'collapsible-gates': { no: '06', name: 'Collapsible Gates', match: (g) => /collapsible/i.test(g.title) },
};
function openService(id) {
  const info = SERVICE_INFO[id];
  const item = $(`.svc__item[data-service="${id}"]`);
  if (!info || !item) return;
  const media = $('.sdetail__media', svcModal);
  media.replaceChildren($('.svc__thumb > *', item).cloneNode(true));
  const mImg = $('img', media); if (mImg) mImg.loading = 'eager';
  $('.sdetail__no', svcModal).textContent = `${info.no} — Service`;
  $('.sdetail__title', svcModal).textContent = info.name;
  $('.sdetail__desc', svcModal).textContent = $('.svc__body > p', item).textContent;
  const related = galleryData.filter(info.match);
  const types = [...new Set(related.map((g) => g.title))];
  const typesEl = $('.sdetail__types', svcModal);
  const thumbs = $('.sdetail__thumbs', svcModal);
  const sub = $('.sdetail__sub', svcModal);
  typesEl.replaceChildren(...types.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  thumbs.replaceChildren(...related.slice(0, 8).map((g) => {
    const b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', `View ${g.title}`);
    const im = document.createElement('img'); im.src = g.src; im.alt = g.alt; im.loading = 'lazy';
    b.append(im);
    b.addEventListener('click', () => { svcModal.close(); openLightbox(related, related.indexOf(g)); });
    return b;
  }));
  $('.sdetail__empty', svcModal)?.remove();
  sub.hidden = !related.length;
  if (!related.length) {
    const p = document.createElement('p'); p.className = 'sdetail__empty';
    p.textContent = 'Tell us the opening size, location and how you would like it to operate, and our team will advise you and prepare a quotation.';
    thumbs.before(p);
  }
  $('.sdetail__actions [data-quote]', svcModal).dataset.quote = info.name;
  $('.sdetail__wa', svcModal).href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(`Hello APS Fabrication, I would like a quote for ${info.name}.`)}`;
  svcModal.showModal();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-detail]');
  if (b) openService(b.dataset.detail);
});
for (const dlg of [svcModal, $('#lightbox')]) {
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('[data-close]')) dlg.close();
  });
}
$('.sdetail__actions [data-quote]', svcModal).addEventListener('click', () => svcModal.close());

/* ---------------- gallery ---------------- */
const grid = $('#gallery-grid');
const items = $$('.gitem', grid);
const galleryData = items.map((el) => {
  const img = $('img', el);
  const cap = $('figcaption', el);
  return { el, cat: el.dataset.cat, src: img.currentSrc || img.src, alt: img.alt, title: cap.lastChild.textContent.trim(), label: $('span', cap).textContent };
});
const filters = $$('.filter');
const ink = $('.filters__ink');
const moreBtn = $('#gallery-more');
const status = $('.gallery__status');
const PAGE = desktop.matches ? 18 : 12;
let curFilter = 'all', limit = PAGE;

filters.forEach((f) => {
  const n = f.dataset.filter === 'all' ? items.length : items.filter((i) => i.dataset.cat === f.dataset.filter).length;
  $('sup', f).textContent = n;
});
function moveInk(btn) {
  const p = btn.parentElement.getBoundingClientRect(), r = btn.getBoundingClientRect();
  ink.style.width = `${r.width}px`;
  ink.style.transform = `translateX(${r.left - p.left + btn.parentElement.scrollLeft}px)`;
}
const filtered = () => galleryData.filter((g) => curFilter === 'all' || g.cat === curFilter);
function renderGallery() {
  const list = filtered();
  const shown = new Set(list.slice(0, limit).map((g) => g.el));
  items.forEach((el) => { el.hidden = !shown.has(el); });
  const remaining = list.length - Math.min(limit, list.length);
  moreBtn.hidden = remaining <= 0;
  $('span', moreBtn).textContent = `View more projects (${remaining})`;
  status.textContent = `Showing ${Math.min(limit, list.length)} of ${list.length} projects`;
}
function withTransition(fn) {
  if (document.startViewTransition && !reduceMotion.matches) {
    items.forEach((el, i) => { el.style.viewTransitionName = el.hidden ? 'none' : `g${i}`; });
    const t = document.startViewTransition(() => {
      fn();
      items.forEach((el, i) => { el.style.viewTransitionName = el.hidden ? 'none' : `g${i}`; });
    });
    t.finished.finally(() => items.forEach((el) => { el.style.viewTransitionName = ''; }));
  } else fn();
}
filters.forEach((f) => f.addEventListener('click', () => {
  if (f.dataset.filter === curFilter) return;
  filters.forEach((x) => { x.classList.toggle('is-active', x === f); x.setAttribute('aria-pressed', String(x === f)); });
  moveInk(f);
  f.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  withTransition(() => { curFilter = f.dataset.filter; limit = PAGE; renderGallery(); });
}));
moreBtn.addEventListener('click', () => { limit += PAGE; renderGallery(); });
renderGallery();
const placeInk = () => moveInk($('.filter.is-active'));
placeInk();
addEventListener('resize', placeInk, { passive: true });
document.fonts?.ready.then(placeInk);
$('.filters').addEventListener('scroll', placeInk, { passive: true });

/* ---------------- lightbox ---------------- */
const lb = $('#lightbox');
const lbImg = $('.lightbox__img', lb);
let lbList = [], lbIdx = 0;
const SERVICE_FOR_CAT = { railings: 'Railings', gates: 'Gates', roofing: 'Roofing', furniture: 'Metal Furniture', sculptures: 'Sculptures & Art', architectural: 'Other' };
function showLb(i) {
  lbIdx = (i + lbList.length) % lbList.length;
  const g = lbList[lbIdx];
  lbImg.src = g.src; lbImg.alt = g.alt;
  lbImg.style.animation = 'none'; void lbImg.offsetWidth; lbImg.style.animation = '';
  $('.lightbox__cat', lb).textContent = g.label;
  $('.lightbox__title', lb).textContent = g.title;
  $('.lightbox__count', lb).textContent = `${String(lbIdx + 1).padStart(2, '0')} / ${String(lbList.length).padStart(2, '0')}`;
  const multi = lbList.length > 1;
  $('.lightbox__prev', lb).hidden = !multi; $('.lightbox__next', lb).hidden = !multi;
  const next = lbList[(lbIdx + 1) % lbList.length]; if (next) new Image().src = next.src;
}
function openLightbox(list, i) { lbList = list; showLb(i); lb.showModal(); }
items.forEach((el) => $('.gitem__btn', el).addEventListener('click', () => {
  const list = filtered();
  openLightbox(list, list.findIndex((g) => g.el === el));
}));
$('.lightbox__prev', lb).addEventListener('click', () => showLb(lbIdx - 1));
$('.lightbox__next', lb).addEventListener('click', () => showLb(lbIdx + 1));
lb.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') showLb(lbIdx - 1);
  if (e.key === 'ArrowRight') showLb(lbIdx + 1);
});
let touchX = null;
lb.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
lb.addEventListener('touchend', (e) => {
  if (touchX == null) return;
  const dx = e.changedTouches[0].clientX - touchX; touchX = null;
  if (Math.abs(dx) > 50) showLb(lbIdx + (dx < 0 ? 1 : -1));
});
$('.lightbox__enquire', lb).addEventListener('click', () => {
  const g = lbList[lbIdx];
  lb.close();
  prefillQuote(SERVICE_FOR_CAT[g.cat], `I'm interested in work similar to "${g.title}" (${g.label}) from your project gallery.`);
});

/* ---------------- process timeline ---------------- */
const timeline = $('.timeline');
const rail = $('.timeline__rail');
const steps = $$('.step');
function updateTimeline() {
  if (!timeline) return;
  const r = timeline.getBoundingClientRect();
  const vertical = !matchMedia('(min-width: 761px)').matches;
  const start = innerHeight * 0.8, span = vertical ? r.height : r.height + innerHeight * 0.35;
  const p = Math.max(0, Math.min(1, (start - r.top) / span));
  rail.style.setProperty('--p', p.toFixed(3));
  steps.forEach((s, i) => {
    const on = vertical ? s.getBoundingClientRect().top < innerHeight * 0.78 : p >= i / steps.length + 0.02;
    s.classList.toggle('is-on', on || reduceMotion.matches);
  });
}

/* ---------------- back to top ---------------- */
const toTop = $('#totop');
function updateToTop(y) {
  toTop.classList.toggle('is-visible', y > 700);
  const max = document.documentElement.scrollHeight - innerHeight;
  toTop.style.setProperty('--p', max > 0 ? (y / max).toFixed(3) : 0);
}
toTop.addEventListener('click', () => { scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' }); $('.brand').focus({ preventScroll: true }); });

addEventListener('scroll', () => {
  onScrollHeader();
  if (!ticking) { ticking = true; requestAnimationFrame(onScrollFx); }
}, { passive: true });
onScrollHeader(); onScrollFx();

/* ---------------- quote form ---------------- */
const fileInput = $('#q-file');
const drop = $('#q-drop');
const MAX_MB = 8;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
const alertBox = $('#quote-alert');
const done = $('#quote-done');

function setError(name, msg) {
  const input = form.elements[name];
  const err = $(`#q-${name === 'attachment' ? 'file' : name}-err`);
  const field = (input?.closest?.('.field')) || err?.closest('.field');
  if (err) err.textContent = msg || '';
  field?.classList.toggle('is-invalid', !!msg);
  if (input && input.setAttribute) {
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (err) input.setAttribute('aria-describedby', err.id);
  }
}
const normPhone = (v) => {
  const d = v.replace(/\D/g, '');
  return /^[+\d][\d\s\-().]{6,}$/.test(v.trim()) && d.length >= 10 && d.length <= 15;
};
const RULES = {
  name: (v) => (v.trim().length >= 2 ? '' : 'Please enter your name.'),
  phone: (v) => (normPhone(v) ? '' : 'Please enter a valid phone number (10 digits, or with country code).'),
  email: (v) => (!v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Please enter a valid email address.'),
  service: (v) => (v ? '' : 'Please choose a service.'),
  location: (v) => (v.trim().length >= 2 ? '' : 'Please enter the project location.'),
  description: (v) => (v.trim().length >= 10 ? '' : 'Please describe your project (at least 10 characters).'),
};
function validateField(name) {
  const msg = RULES[name](form.elements[name].value);
  setError(name, msg);
  return !msg;
}
Object.keys(RULES).forEach((n) => {
  const el = form.elements[n];
  el.addEventListener('blur', () => { if (el.value || el.closest('.field').classList.contains('is-invalid')) validateField(n); });
  el.addEventListener('input', () => { if (el.closest('.field').classList.contains('is-invalid')) validateField(n); });
  el.addEventListener('change', () => { if (el.closest('.field').classList.contains('is-invalid')) validateField(n); });
});

function setFile(file) {
  setError('attachment', '');
  if (file && !OK_TYPES.includes(file.type) && !/\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(file.name)) {
    setError('attachment', 'Please attach a JPG, PNG, WebP, HEIC image or a PDF.'); file = null;
  } else if (file && file.size > MAX_MB * 1024 * 1024) {
    setError('attachment', `The file is too large (max ${MAX_MB} MB).`); file = null;
  }
  if (!file) fileInput.value = '';
  else if (fileInput.files[0] !== file) { const dt = new DataTransfer(); dt.items.add(file); fileInput.files = dt.files; }
  drop.classList.toggle('has-file', !!file);
  $('.drop__file', drop).hidden = !file;
  const size = file ? (file.size < 1048576 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1048576).toFixed(1)} MB`) : '';
  $('.drop__name', drop).textContent = file ? `${file.name} · ${size}` : '';
}
fileInput.addEventListener('change', () => setFile(fileInput.files[0] || null));
$('.drop__remove', drop).addEventListener('click', (e) => { e.preventDefault(); setFile(null); });
['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) setFile(f); });

function waMessage() {
  const v = (n) => form.elements[n].value.trim();
  const text = `*New enquiry from the APS Fabrication website*\n\nName: ${v('name')}\nPhone: ${v('phone')}\nEmail: ${v('email') || '-'}\nService: ${v('service') || '-'}\nLocation: ${v('location')}\nProject: ${v('description')}`;
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}
function showAlert(message) {
  alertBox.replaceChildren();
  const p = document.createElement('p'); p.textContent = message;
  const a = document.createElement('a');
  a.className = 'btn btn--ghost'; a.href = waMessage(); a.target = '_blank'; a.rel = 'noopener';
  a.innerHTML = '<svg><use href="#i-wa"/></svg><span>Send via WhatsApp instead</span>';
  alertBox.append(p, a);
  alertBox.hidden = false;
}
function showForm() {
  if (!done.hidden) { done.hidden = true; form.hidden = false; }
}
$('#quote-again').addEventListener('click', () => { showForm(); $('#q-name').focus(); });

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  alertBox.hidden = true;
  const okAll = Object.keys(RULES).map(validateField).every(Boolean);
  if (!okAll) { $('.field.is-invalid input, .field.is-invalid select, .field.is-invalid textarea', form)?.focus(); return; }
  const btn = $('.qform__submit', form);
  btn.classList.add('is-loading'); btn.disabled = true; $('span', btn).textContent = 'Sending…';
  try {
    const res = await fetch(`${API_BASE}/api/enquiry`, { method: 'POST', body: new FormData(form), signal: AbortSignal.timeout(30000) });
    let data = {};
    try { data = await res.json(); } catch { /* non-JSON (e.g. static hosting) */ }
    if (res.ok && data.ok && data.reference) {
      $('#quote-ref').textContent = data.reference;
      $('#quote-wa').href = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(`Hello APS Fabrication, I sent an enquiry from your website. Reference: ${data.reference}`)}`;
      form.reset(); setFile(null);
      form.hidden = true; done.hidden = false; done.focus();
      return;
    }
    if (res.status === 422 && data.errors) {
      Object.entries(data.errors).forEach(([k, m]) => setError(k, m));
      showAlert('Please correct the highlighted fields. Your enquiry has not been sent yet.');
    } else if (res.status === 429) {
      showAlert(data.message || 'Too many attempts. Please wait a few minutes, or send your enquiry via WhatsApp.');
    } else {
      showAlert(`${data.message || 'We could not submit your enquiry online right now.'} It has not been received — please send it via WhatsApp or call +91 98452 53244.`);
    }
  } catch {
    showAlert('We could not reach our server, so your enquiry has not been sent. Please check your connection and try again, or send it via WhatsApp.');
  } finally {
    btn.classList.remove('is-loading'); btn.disabled = false; $('span', btn).textContent = 'Send enquiry';
  }
});

/* ---------------- business hours (India time) ---------------- */
(function hours() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const close = day === 0 ? 0 : day === 6 ? 16 * 60 : 17 * 60 + 30;
  const open = day !== 0 && mins >= 9 * 60 && mins < close;
  $$('.hours tr').forEach((tr) => tr.classList.toggle('is-today', tr.dataset.days.split(',').map(Number).includes(day)));
  const el = $('#open-state');
  el.textContent = open ? 'Open now' : 'Closed now';
  el.classList.toggle('is-open', open);
})();
$('#year').textContent = new Date().getFullYear();

/* ---------------- magnetic buttons (desktop only) ---------------- */
if (finePointer.matches && !reduceMotion.matches) {
  $$('[data-magnetic]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      el.style.transform = `translate(${dx * 0.08}px, ${dy * 0.14}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}
