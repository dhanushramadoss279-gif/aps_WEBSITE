// Chat orchestration: sessions and provider selection.
// To add another AI provider, create a module exporting { name, respond(session, text, runTool) }
// (see anthropic.js) and register it in PROVIDERS.
import { randomUUID } from 'node:crypto';
import { config, hasAnthropicCredential } from '../config.js';
import { COMPANY, whatsappLink } from '../company.js';
import { submitEnquiry } from '../enquiries.js';
import * as anthropic from './anthropic.js';
import * as offline from './offline.js';

const PROVIDERS = { anthropic, offline };

export function activeProvider() {
  const p = config.ai.provider;
  if (p && PROVIDERS[p]) return PROVIDERS[p];
  if (p) console.warn(`[chat] Unknown AI_PROVIDER "${p}", using auto-detection`);
  return hasAnthropicCredential() ? anthropic : offline;
}

// ---- sessions (in memory; a visitor's chat lives for the browser session) ----
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_SESSIONS = 5000;
const MAX_TURNS = 60;
const MAX_SUBMISSIONS = 3;
const sessions = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.lastAt > SESSION_TTL_MS) sessions.delete(id);
}, 10 * 60 * 1000).unref();

function getSession(id) {
  let s = id && sessions.get(id);
  if (!s) {
    if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    s = { id: randomUUID(), history: [], lang: 'en', offline: null, turns: 0, submissions: 0, lastAt: Date.now() };
    sessions.set(s.id, s);
  }
  s.lastAt = Date.now();
  return s;
}


const MSG = {
  en: {
    error: `Sorry, I'm having trouble answering right now. Please try again in a moment, or call ${COMPANY.phones[0]} / message us on WhatsApp.`,
    limit: `This chat has reached its limit. Please call ${COMPANY.phones[0]} or message us on WhatsApp and our team will help you.`,
    tooMany: 'You have already submitted several enquiries in this chat. Our team will contact you soon; for anything else please call or WhatsApp us.',
    refused: `I can't help with that here. For questions about our fabrication work, please ask me or call ${COMPANY.phones[0]}.`,
  },
};

/** Handle one chat message. Always resolves to a JSON-able reply (never claims success that didn't happen). */
export async function handleChat({ sessionId, text }) {
  const session = getSession(sessionId);
  const m = MSG.en;
  const base = { sessionId: session.id, language: session.lang };

  if (++session.turns > MAX_TURNS) return { ...base, reply: m.limit, whatsapp: whatsappLink() };

  const runTool = async (input) => {
    if (session.submissions >= MAX_SUBMISSIONS) return { ok: false, error: m.tooMany };
    try {
      const r = submitEnquiry(
        {
          name: input.name, phone: input.phone, email: input.email ?? '', service: input.service,
          location: input.location, description: input.requirements ?? input.description,
          budget: input.budget ?? '', contactTime: input.contact_time ?? input.contactTime,
          language: 'en',
        },
        { source: 'chat', requireContactTime: true },
      );
      if (r.ok) session.submissions += 1;
      return r.ok ? { ok: true, reference: r.reference } : { ok: false, errors: r.errors };
    } catch (err) {
      console.error('[chat] failed to store enquiry:', err);
      return { ok: false, error: 'storage_failed', message: 'The enquiry could not be saved. It was NOT submitted.' };
    }
  };

  // The offline assistant throws on storage failure so it can show its own message.
  const offlineSubmit = async (input) => {
    const r = await runTool({ ...input, requirements: input.description, contact_time: input.contactTime });
    if (r.error === 'storage_failed') throw new Error('storage_failed');
    if (r.error) return { ok: false, errors: { name: r.error } };
    return r;
  };

  const provider = activeProvider();
  if (provider === offline) {
    const out = await offline.respond(session, text, offlineSubmit);
    return { ...base, mode: 'offline', ...out };
  }

  try {
    const out = await provider.respond(session, text, runTool);
    if (out.refused) return { ...base, mode: 'ai', reply: m.refused };
    const reply = out.reply || m.error;
    return {
      ...base,
      mode: 'ai',
      reply,
      ...(out.enquiry ? { enquiry: out.enquiry, whatsapp: whatsappLink() } : {}),
    };
  } catch (err) {
    // If an enquiry was stored before the failure, say so truthfully.
    if (err.enquiry) {
      const ok = `Your enquiry has been submitted. Reference: ${err.enquiry.reference}.`;
      return { ...base, mode: 'ai', reply: ok, enquiry: err.enquiry, whatsapp: whatsappLink() };
    }
    return { ...base, mode: 'ai', error: 'provider_error', reply: m.error, whatsapp: whatsappLink() };
  }
}
