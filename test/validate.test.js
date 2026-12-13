import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useTempData } from './helpers.js';
useTempData();
const { normalisePhone, matchService, validateEnquiry } = await import('../server/validate.js');

test('normalises Indian and international phone numbers', () => {
  assert.equal(normalisePhone('98450 12345'), '+919845012345');
  assert.equal(normalisePhone('098450-12345'), '+919845012345');
  assert.equal(normalisePhone('+91 98452 53244'), '+919845253244');
  assert.equal(normalisePhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(normalisePhone('12345'), '');
  assert.equal(normalisePhone('call me'), '');
});

test('maps free text to services, most specific first', () => {
  assert.equal(matchService('collapsible gate'), 'Collapsible Gates');
  assert.equal(matchService('Gates'), 'Gates');
  assert.equal(matchService('glass railing'), 'Railings');
  assert.equal(matchService('please start'), 'Other');
  assert.equal(matchService('Sculptures & Art'), 'Sculptures & Art');
});

test('validates enquiries', () => {
  const ok = validateEnquiry({ name: 'Ravi', phone: '9845012345', service: 'Railings', location: 'Bangalore', description: 'Glass railing for stairs' });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.email, null);
  const bad = validateEnquiry({ name: 'R', phone: '1', email: 'x@', location: '', description: 'short' });
  assert.equal(bad.ok, false);
  assert.deepEqual(Object.keys(bad.errors).sort(), ['description', 'email', 'location', 'name', 'phone', 'service']);
  const chat = validateEnquiry({ name: 'Ravi', phone: '9845012345', service: 'Gates', location: 'BLR', description: 'Main gate 12 ft' }, { requireContactTime: true });
  assert.ok(chat.errors.contactTime);
});
