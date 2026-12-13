// APS Fabrication web server: serves the website and the enquiry / chatbot API.
import express from 'express';
import compression from 'compression';
import multer from 'multer';
import path from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { open, unlink } from 'node:fs/promises';
import { config, ROOT } from './config.js';
import { UPLOAD_DIR, listEnquiries, getEnquiry, setStatus, STATUSES } from './db.js';
import { submitEnquiry } from './enquiries.js';
import { handleChat, activeProvider } from './chat/index.js';
import { cleanChatMessage } from './validate.js';
import { rateLimit } from './rate-limit.js';

const app = express();
app.disable('x-powered-by');
if (config.trustProxy !== 'false') {
  app.set('trust proxy', /^\d+$/.test(config.trustProxy) ? Number(config.trustProxy) : config.trustProxy === 'true' ? 1 : config.trustProxy);
}

// ---------- security headers ----------
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  'frame-src https://www.google.com https://maps.google.com',
  "form-action 'self'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  "object-src 'none'",
].join('; ');

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CSP);
  next();
});
app.use(compression());

// ---------- CORS (only for origins listed in ALLOWED_ORIGINS) ----------
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && config.allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// ---------- API ----------
const api = express.Router();
api.use(express.json({ limit: '20kb' }));

api.get('/health', (req, res) => {
  res.json({ ok: true, chat: activeProvider().name, time: new Date().toISOString() });
});

// Quotation form (multipart, optional file).
const ALLOWED_UPLOADS = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic', 'image/heif': '.heif', 'application/pdf': '.pdf',
};
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${randomBytes(8).toString('hex')}${ALLOWED_UPLOADS[file.mimetype] || ''}`),
  }),
  limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 1, fields: 20, fieldSize: 8 * 1024 },
  fileFilter: (req, file, cb) =>
    ALLOWED_UPLOADS[file.mimetype] ? cb(null, true) : cb(Object.assign(new Error('unsupported_file'), { status: 415 })),
});

async function looksLikeAllowedFile(filePath) {
  const fh = await open(filePath, 'r');
  try {
    const { buffer } = await fh.read(Buffer.alloc(12), 0, 12, 0);
    const hex = buffer.toString('hex');
    const ascii = buffer.toString('latin1');
    return (
      hex.startsWith('ffd8ff') || // JPEG
      hex.startsWith('89504e47') || // PNG
      (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') ||
      ascii.startsWith('%PDF') ||
      ascii.slice(4, 8) === 'ftyp' // HEIC/HEIF
    );
  } finally {
    await fh.close();
  }
}

api.post('/enquiry', rateLimit({ name: 'enquiry', max: config.rate.enquiryPerWindow, windowMs: config.rate.enquiryWindowMin * 60_000 }),
  upload.single('attachment'),
  async (req, res) => {
    const file = req.file;
    const discard = () => file && unlink(file.path).catch(() => {});
    try {
      // Honeypot: real visitors never fill this hidden field. Pretend nothing happened, store nothing.
      if (req.body?.website) {
        discard();
        return res.status(400).json({ ok: false, error: 'rejected', message: 'Your enquiry could not be accepted.' });
      }
      if (file && !(await looksLikeAllowedFile(file.path))) {
        discard();
        return res.status(415).json({ ok: false, error: 'unsupported_file', message: 'Please attach a JPG, PNG, WebP, HEIC image or a PDF.' });
      }
      const attachment = file
        ? { file: path.basename(file.path), originalName: file.originalname.slice(0, 150), mime: file.mimetype, size: file.size }
        : null;
      const result = submitEnquiry(req.body ?? {}, { source: 'form', attachment });
      if (!result.ok) {
        discard();
        return res.status(422).json({ ok: false, error: 'validation', errors: result.errors });
      }
      res.status(201).json({ ok: true, reference: result.reference });
    } catch (err) {
      discard();
      console.error('[enquiry] failed:', err);
      res.status(500).json({ ok: false, error: 'server_error', message: 'Your enquiry could not be saved. Please call or WhatsApp us.' });
    }
  });

api.post('/chat', rateLimit({ name: 'chat', max: config.rate.chatPerWindow, windowMs: config.rate.chatWindowMin * 60_000 }),
  async (req, res) => {
    const text = cleanChatMessage(req.body?.message);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.slice(0, 64) : '';
    if (!text) return res.status(400).json({ ok: false, error: 'empty_message' });
    try {
      res.json({ ok: true, ...(await handleChat({ sessionId, text })) });
    } catch (err) {
      console.error('[chat] unexpected error:', err);
      res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

// ---------- admin (enquiry retrieval) ----------
function requireAdmin(req, res, next) {
  if (!config.adminToken || config.adminToken.length < 16) {
    return res.status(503).json({ ok: false, error: 'admin_disabled', message: 'Set ADMIN_TOKEN (16+ characters) in .env to enable.' });
  }
  const given = Buffer.from((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(config.adminToken);
  if (given.length !== want.length || !timingSafeEqual(given, want)) {
    return res.status(401).json({ ok: false, error: 'unauthorized' });
  }
  res.setHeader('Cache-Control', 'no-store');
  next();
}
const admin = express.Router();
admin.use(rateLimit({ name: 'admin', max: 120, windowMs: 5 * 60_000 }), requireAdmin);

admin.get('/enquiries', (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const status = STATUSES.includes(req.query.status) ? req.query.status : undefined;
  res.json({ ok: true, statuses: STATUSES, ...listEnquiries({ limit, offset, status }) });
});

admin.get('/enquiries.csv', (req, res) => {
  const { items } = listEnquiries({ limit: 100000 });
  const cols = ['reference', 'created_at', 'source', 'language', 'status', 'name', 'phone', 'email', 'service', 'location', 'description', 'budget', 'contact_time'];
  const esc = (v) => {
    let s = v == null ? '' : String(v);
    if (/^[=\-@\t\r]/.test(s) || /^\+(?!\d+$)/.test(s)) s = `'${s}`; // prevent spreadsheet formula injection
    return `"${s.replace(/"/g, '""')}"`;
  };
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="aps-enquiries.csv"');
  res.send('﻿' + [cols.join(','), ...items.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n'));
});

admin.patch('/enquiries/:id', (req, res) => {
  const status = req.body?.status;
  if (!STATUSES.includes(status)) return res.status(400).json({ ok: false, error: 'invalid_status' });
  res.json({ ok: setStatus(Number(req.params.id), status) });
});

admin.get('/enquiries/:id/attachment', (req, res) => {
  const e = getEnquiry(Number(req.params.id));
  if (!e?.attachment) return res.status(404).json({ ok: false, error: 'not_found' });
  res.download(path.join(UPLOAD_DIR, path.basename(e.attachment.file)), e.attachment.originalName);
});

api.use('/admin', admin);
app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'not_found' }));

// ---------- website (only public files are exposed) ----------
const sendPage = (file) => (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(ROOT, file));
};
app.get(['/', '/index.html'], sendPage('index.html'));
app.get(['/admin', '/admin.html'], (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  sendPage('admin.html')(req, res, next);
});
for (const f of ['robots.txt', 'sitemap.xml', 'site.webmanifest', '404.html', 'favicon.ico']) app.get(`/${f}`, sendPage(f));
app.use('/assets', express.static(path.join(ROOT, 'assets'), { maxAge: '7d', fallthrough: false, index: false }));

app.use((req, res) => {
  res.status(404);
  if (req.accepts('html')) return res.sendFile(path.join(ROOT, '404.html'));
  res.type('txt').send('Not found');
});

// ---------- errors ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === 'LIMIT_FILE_SIZE' ? `The file is too large (max ${config.maxUploadMb} MB).` : 'The upload could not be processed.';
    return res.status(413).json({ ok: false, error: err.code, message });
  }
  if (err.message === 'unsupported_file') {
    return res.status(415).json({ ok: false, error: 'unsupported_file', message: 'Please attach a JPG, PNG, WebP, HEIC image or a PDF.' });
  }
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ ok: false, error: 'bad_request' });
  }
  if (err.status === 404 || err.statusCode === 404) return res.status(404).type('txt').send('Not found');
  console.error('[server] unhandled error:', err);
  res.status(500).json({ ok: false, error: 'server_error' });
});

app.listen(config.port, config.host, () => {
  console.log(`APS Fabrication site running at http://localhost:${config.port}  (chat: ${activeProvider().name})`);
});
