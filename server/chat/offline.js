// Rule-based assistant (English).
// Used when no AI provider is configured, so the chatbot and enquiry collection always work.
// It only ever states facts from company.js.
import { COMPANY, SERVICES } from '../company.js';
import { normalisePhone, matchService } from '../validate.js';

export const name = 'offline';

const P1 = COMPANY.phones[0];
const svcList = () => SERVICES.map((s) => `• ${s.en}`).join('\n');

const T = {
  en: {
    chips: ['Our services', 'Request a quote', 'Contact details', 'Business hours'],
    greet: `Hello! I'm the ${COMPANY.name} assistant. I can tell you about our services, share our contact details and business hours, or take a quotation request. How can I help?`,
    about: `${COMPANY.about} Would you like to see our services or request a quote?`,
    services: `We offer:\n${svcList()}\nWe also make custom metal furniture, sculptures and other architectural metal work. Which one interests you?`,
    service: (s) => `${s.en}: ${s.desc} Would you like to request a quote for this?`,
    contact: `You can reach us at:\n• Phone: ${COMPANY.phones.join(' / ')}\n• Email: ${COMPANY.email}\n• WhatsApp: +${COMPANY.whatsapp}\n• Address: ${COMPANY.address}`,
    address: `Our address is ${COMPANY.address}. You can get directions on Google Maps using the link below.`,
    hours: `Our office hours:\n${COMPANY.hours.map((h) => `• ${h.days}: ${h.time}`).join('\n')}`,
    whatsapp: `You can message us on WhatsApp at +${COMPANY.whatsapp} — tap the WhatsApp button below.`,
    price: `Every project is custom, so we don't publish fixed prices — the cost depends on the design, size, material and site. I can take your requirements and our team will get back to you with a quotation. Shall we start?`,
    unknown: `I'm not sure about that. I can help with our services, contact details, business hours or a quotation request. For anything specific, please call ${P1}.`,
    thanks: `You're welcome! Is there anything else I can help you with?`,
    offerChips: ['Yes, start', 'No, thanks'],
    askName: `Great, let's prepare your quotation request. What is your name?`,
    askPhone: (n) => `Thanks, ${n}. What phone number can our team reach you on?`,
    badName: `Please tell me your name (at least 2 letters).`,
    badPhone: `That doesn't look like a valid phone number. Please enter a 10-digit mobile number, or include the country code.`,
    askEmail: `What is your email address? (optional — type "skip" to leave it out)`,
    badEmail: `That email doesn't look right. Please check it, or type "skip".`,
    askService: `Which fabrication service do you need?`,
    serviceChips: [...SERVICES.map((s) => s.en), 'Metal Furniture', 'Other'],
    askLocation: `Where is the project located? (area / city)`,
    badLocation: `Please tell me the project location (area or city).`,
    askReq: `Please describe your requirements — for example the type, approximate size, material or finish you have in mind.`,
    shortReq: `Could you add a little more detail (a short sentence is enough)?`,
    askBudget: `Do you have an estimated budget? (optional — type "skip")`,
    askTime: `When is the best time for our team to contact you?`,
    timeChips: ['Morning (9–12)', 'Afternoon (12–4)', 'Evening (4–6)', 'Anytime'],
    skip: 'Skip',
    summary: 'Please check your details:',
    labels: { name: 'Name', phone: 'Phone', email: 'Email', service: 'Service', location: 'Location', description: 'Requirements', budget: 'Budget', contactTime: 'Contact time' },
    notGiven: '—',
    confirmQ: 'Shall I submit this enquiry?',
    confirmChips: ['Yes, submit', 'Start over', 'Cancel'],
    confirmAgain: 'Please reply "yes" to submit, "start over" to change the details, or "cancel".',
    submitted: (r) => `Your enquiry has been submitted. Reference: ${r}. Our team will contact you at your preferred time. For anything urgent, you can also message us on WhatsApp.`,
    invalid: 'Some details need correcting, so the enquiry was not submitted yet. Let\'s fix them.',
    submitFail: `Sorry — a technical problem stopped your enquiry from being submitted, so we have NOT received it yet. Please call ${P1} or send your details on WhatsApp.`,
    cancelled: `No problem — I've cancelled the quotation request. Anything else I can help with?`,
  },
};

const RE = {
  yes: /^(y|yes|yeah|yep|ok|okay|sure|submit|confirm|start|go ahead|please do)/i,
  no: /^(n|no|nope|not now|no thanks|cancel|stop)/i,
  restart: /^(start over|restart|edit|change)/i,
  cancel: /^(cancel|stop|quit|exit)/i,
  skip: /^(skip|no|none|nil|na|n\/a|-|not now)\.?$/i,
  email: /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/,
  greet: /^(hi|hello|hey|hai|good (morning|afternoon|evening)|namaste|vanakkam)\b/i,
  thanks: /(thank|thanks|thx)/i,
  quote: /(quote|quotation|estimate|enquir|inquir|site visit|book)/i,
  price: /(price|cost|rate|charges?|how much|budget|per (sq|kg|feet|ft))/i,
  whatsapp: /(whats ?app)/i,
  hours: /(hour|timing|open|close|working time|office time)/i,
  address: /(address|where|located|location|map|direction|office)/i,
  contact: /(contact|phone|call|number|mobile|email|mail|reach)/i,
  services: /(service|what do you (do|make)|products?|work)/i,
  about: /(about|company|who are|experience|since|history|team)/i,
};

const wa = () => `https://wa.me/${COMPANY.whatsapp}`;

function summary(d, t) {
  const L = t.labels;
  return [
    t.summary,
    `• ${L.name}: ${d.name}`,
    `• ${L.phone}: ${d.phone}`,
    `• ${L.email}: ${d.email || t.notGiven}`,
    `• ${L.service}: ${d.service}`,
    `• ${L.location}: ${d.location}`,
    `• ${L.description}: ${d.description}`,
    `• ${L.budget}: ${d.budget || t.notGiven}`,
    `• ${L.contactTime}: ${d.contactTime}`,
    '',
    t.confirmQ,
  ].join('\n');
}

const ask = (reply, chips) => ({ reply, suggestions: chips });

function startFlow(state, t) {
  state.step = 'name';
  state.data = {};
  return ask(t.askName);
}

/**
 * @param {object} session  - session.offline holds the flow state; session.lang is 'en'
 * @param {string} text
 * @param {(input) => Promise<object>} submit - stores the enquiry; returns {ok, reference} | {ok:false, errors}; throws on failure
 */
export async function respond(session, text, submit) {
  const t = T.en;
  const st = (session.offline ??= { step: null, data: {} });
  const msg = text.trim();
  const d = st.data;

  if (st.step && st.step !== 'offer' && RE.cancel.test(msg)) {
    st.step = null;
    st.data = {};
    return ask(t.cancelled, t.chips);
  }

  switch (st.step) {
    case 'offer':
      st.step = null;
      if (RE.yes.test(msg)) return startFlow(st, t);
      if (RE.no.test(msg)) return ask(t.thanks, t.chips);
      break; // treat as a new question
    case 'name':
      if (msg.length < 2 || /\d{4,}/.test(msg)) return ask(t.badName);
      d.name = msg.slice(0, 80);
      st.step = 'phone';
      return ask(t.askPhone(d.name));
    case 'phone': {
      const p = normalisePhone(msg);
      if (!p) return ask(t.badPhone);
      d.phone = p;
      st.step = 'email';
      return ask(t.askEmail, [t.skip]);
    }
    case 'email':
      if (RE.skip.test(msg)) d.email = null;
      else if (RE.email.test(msg)) d.email = msg.toLowerCase();
      else return ask(t.badEmail, [t.skip]);
      st.step = 'service';
      return ask(t.askService, t.serviceChips);
    case 'service':
      d.service = matchService(msg) || 'Other';
      st.step = 'location';
      return ask(t.askLocation);
    case 'location':
      if (msg.length < 2) return ask(t.badLocation);
      d.location = msg.slice(0, 160);
      st.step = 'description';
      return ask(t.askReq);
    case 'description':
      if (msg.length < 10) return ask(t.shortReq);
      d.description = msg;
      st.step = 'budget';
      return ask(t.askBudget, [t.skip]);
    case 'budget':
      d.budget = RE.skip.test(msg) ? null : msg.slice(0, 80);
      st.step = 'contactTime';
      return ask(t.askTime, t.timeChips);
    case 'contactTime':
      d.contactTime = msg.slice(0, 80);
      st.step = 'confirm';
      return ask(summary(d, t), t.confirmChips);
    case 'confirm': {
      if (RE.restart.test(msg)) return startFlow(st, t);
      if (RE.no.test(msg)) {
        st.step = null;
        st.data = {};
        return ask(t.cancelled, t.chips);
      }
      if (!RE.yes.test(msg)) return ask(t.confirmAgain, t.confirmChips);
      let out;
      try {
        out = await submit({ ...d, language: 'en' });
      } catch {
        return { reply: t.submitFail, suggestions: t.confirmChips, whatsapp: wa() };
      }
      if (!out.ok) {
        // Re-ask the first invalid field.
        const order = ['name', 'phone', 'email', 'service', 'location', 'description', 'contactTime'];
        const first = order.find((k) => out.errors?.[k]) || 'name';
        st.step = first;
        const prompts = { name: t.askName, phone: t.askPhone(d.name || ''), email: t.askEmail, service: t.askService, location: t.askLocation, description: t.askReq, contactTime: t.askTime };
        return ask(`${t.invalid}\n${prompts[first]}`);
      }
      st.step = null;
      st.data = {};
      return { reply: t.submitted(out.reference), enquiry: { reference: out.reference }, whatsapp: wa(), suggestions: t.chips };
    }
  }

  // Free-form questions.
  if (RE.quote.test(msg)) return startFlow(st, t);
  if (RE.price.test(msg)) {
    st.step = 'offer';
    return ask(t.price, t.offerChips);
  }
  const svc = matchService(msg);
  if (svc && svc !== 'Other') {
    const s = SERVICES.find((x) => x.en === svc);
    if (s) {
      st.step = 'offer';
      return ask(t.service(s), t.offerChips);
    }
  }
  if (RE.whatsapp.test(msg)) return { reply: t.whatsapp, whatsapp: wa(), suggestions: t.chips };
  if (RE.hours.test(msg)) return ask(t.hours, t.chips);
  if (RE.address.test(msg)) return { reply: t.address, maps: COMPANY.mapsUrl, suggestions: t.chips };
  if (RE.contact.test(msg)) return { reply: t.contact, whatsapp: wa(), suggestions: t.chips };
  if (RE.services.test(msg)) return ask(t.services, t.chips);
  if (RE.about.test(msg)) return ask(t.about, t.chips);
  if (RE.thanks.test(msg)) return ask(t.thanks, t.chips);
  if (RE.greet.test(msg)) return ask(t.greet, t.chips);
  if (RE.yes.test(msg)) return startFlow(st, t);
  return ask(t.unknown, t.chips);
}
