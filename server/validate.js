import { SERVICE_NAMES } from './company.js';

const clean = (v, max) =>
  typeof v === 'string'
    ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+\n/g, '\n').trim().slice(0, max)
    : '';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

/** Normalise a phone number; returns E.164-ish "+91XXXXXXXXXX" or '' if invalid. */
export function normalisePhone(raw) {
  const s = clean(raw, 40);
  if (!/^[+\d][\d\s\-().]{6,}$/.test(s)) return '';
  let digits = s.replace(/\D/g, '');
  if (s.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : '';
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`; // Indian mobile
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : '';
}

export function matchService(raw) {
  const s = clean(raw, 80).toLowerCase();
  if (!s) return '';
  const exact = SERVICE_NAMES.find((n) => n.toLowerCase() === s);
  if (exact) return exact;
  // Most specific first ("collapsible gate" must not match "gate").
  const KEYWORDS = [
    ['Collapsible Gates', /collaps/],
    ['Rolling Shutters', /shutter/],
    ['Window Grills', /grill|grille/],
    ['Railings', /railing|handrail|balustrade/],
    ['Roofing', /roof|canopy|skylight|shed/],
    ['Gates', /gate/],
    ['Metal Furniture', /furniture|table|sofa|chair|mirror|swing/],
    ['Sculptures & Art', /sculpt|\bart\b|artwork|corten/],
  ];
  const hit = KEYWORDS.find(([, re]) => re.test(s));
  return hit ? hit[0] : 'Other';
}

/**
 * Validate an enquiry from the form or the chatbot.
 * Returns { ok: true, value } or { ok: false, errors: { field: message } }.
 */
export function validateEnquiry(input, { requireContactTime = false } = {}) {
  const errors = {};
  const v = {
    name: clean(input.name, 80),
    phone: normalisePhone(input.phone),
    email: clean(input.email, 254).toLowerCase(),
    service: matchService(input.service),
    location: clean(input.location, 160),
    description: clean(input.description, 3000),
    budget: clean(input.budget, 80),
    contactTime: clean(input.contactTime, 80),
    language: 'en',
  };

  if (v.name.length < 2) errors.name = 'Please enter your name.';
  if (!v.phone) errors.phone = 'Please enter a valid phone number.';
  if (v.email && !EMAIL_RE.test(v.email)) errors.email = 'Please enter a valid email address.';
  if (!v.service) errors.service = 'Please choose a service.';
  if (v.location.length < 2) errors.location = 'Please enter the project location.';
  if (v.description.length < 10) errors.description = 'Please describe your project (at least 10 characters).';
  if (requireContactTime && !v.contactTime) errors.contactTime = 'Please tell us a preferred time to contact you.';

  for (const k of ['email', 'budget', 'contactTime']) if (!v[k]) v[k] = null;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: v };
}

export function cleanChatMessage(raw) {
  return clean(raw, 1000);
}
