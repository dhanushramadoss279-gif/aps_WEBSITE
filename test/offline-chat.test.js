import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useTempData } from './helpers.js';
useTempData();
process.env.AI_PROVIDER = 'offline';
const { handleChat } = await import('../server/chat/index.js');
const { listEnquiries } = await import('../server/db.js');

async function run(messages) {
  let sessionId = '', last;
  for (const text of messages) { last = await handleChat({ sessionId, text }); sessionId = last.sessionId; }
  return last;
}

test('greets in English', async () => {
  const r = await run(['Hello']);
  assert.equal(r.language, 'en');
  assert.match(r.reply, /^Hello!/);
});

test('never invents prices', async () => {
  const r = await run(['How much per sq ft for a glass railing?']);
  assert.match(r.reply, /don't publish fixed prices/);
});

test('collects and stores an English enquiry, confirming only after saving', async () => {
  const before = listEnquiries().total;
  const r = await run(['I need a quote', 'Anita', '9845012345', 'anita@example.com', 'Window Grills', 'Jayanagar', 'Grills for 4 windows, simple design', '50k', 'Morning (9–12)']);
  assert.match(r.reply, /Shall I submit/);
  assert.equal(listEnquiries().total, before, 'nothing stored before confirmation');
  const done = await handleChat({ sessionId: r.sessionId, text: 'Yes, submit' });
  assert.ok(done.enquiry?.reference);
  const saved = listEnquiries().items[0];
  assert.equal(saved.reference, done.enquiry.reference);
  assert.equal(saved.service, 'Window Grills');
  assert.equal(saved.phone, '+919845012345');
  assert.equal(saved.contact_time, 'Morning (9–12)');
});

test('cancel stops the flow without storing', async () => {
  const before = listEnquiries().total;
  const r = await run(['quote', 'Test', 'cancel']);
  assert.match(r.reply, /cancelled/);
  assert.equal(listEnquiries().total, before);
});
