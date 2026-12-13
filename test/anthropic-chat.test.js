// Exercises the Claude provider's tool loop against a local mock of the Messages API
// (the SDK honours ANTHROPIC_BASE_URL), so no real API key or network is needed.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { useTempData } from './helpers.js';
useTempData();

const requests = [];
let mode = 'tool';
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const json = JSON.parse(body);
    requests.push({ url: req.url, headers: req.headers, json });
    const reply = (content, stop_reason) => {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: `msg_${requests.length}`, type: 'message', role: 'assistant', model: json.model, content, stop_reason, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }));
    };
    if (mode === 'error') { res.writeHead(500, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'boom' } })); }
    if (mode === 'refusal') return reply([], 'refusal');
    const last = json.messages.at(-1);
    const toolResult = Array.isArray(last.content) && last.content.find((b) => b.type === 'tool_result');
    if (toolResult) {
      const out = JSON.parse(toolResult.content);
      return reply([{ type: 'text', text: out.ok ? `Submitted. Reference: ${out.reference}` : 'There was a problem.' }], 'end_turn');
    }
    if (/yes/i.test(last.content)) {
      return reply([{ type: 'tool_use', id: 'toolu_1', name: 'submit_enquiry', input: { name: 'Priya', phone: '9845012345', email: null, service: 'Roofing', location: 'HSR Layout', requirements: 'Glass canopy over the entrance', budget: null, contact_time: 'Evening' } }], 'tool_use');
    }
    return reply([{ type: 'text', text: 'Hello from mock Claude.' }], 'end_turn');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
after(() => server.close());

process.env.ANTHROPIC_API_KEY = 'test-key';
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;
process.env.AI_PROVIDER = 'anthropic';
process.env.AI_TIMEOUT_MS = '5000';
const { handleChat } = await import('../server/chat/index.js');
const { listEnquiries } = await import('../server/db.js');

test('sends a cacheable system prompt, the tool and the configured model; key stays server-side', async () => {
  const r = await handleChat({ sessionId: '', text: 'Hi' });
  assert.equal(r.mode, 'ai');
  assert.equal(r.reply, 'Hello from mock Claude.');
  const q = requests.at(-1);
  assert.equal(q.json.model, 'claude-opus-5-5');
  assert.equal(q.json.output_config.effort, 'low');
  assert.equal(q.json.system[0].cache_control.type, 'ephemeral');
  assert.equal(q.json.tools[0].name, 'submit_enquiry');
  assert.equal(q.json.tools[0].strict, true);
  assert.equal(q.json.fallbacks, 'default');
  assert.equal(q.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.ok((q.headers['x-api-key'] || q.headers.authorization || '').includes('test-key'), 'API key sent by the server');
});

test('runs the submit_enquiry tool, stores the enquiry and returns the reference', async () => {
  const first = await handleChat({ sessionId: '', text: 'I want a quote' });
  const r = await handleChat({ sessionId: first.sessionId, text: 'yes, submit it' });
  assert.ok(r.enquiry?.reference, 'enquiry reference returned');
  assert.match(r.reply, new RegExp(r.enquiry.reference));
  const saved = listEnquiries().items[0];
  assert.equal(saved.reference, r.enquiry.reference);
  assert.equal(saved.source, 'chat');
  assert.equal(saved.service, 'Roofing');
  // History sent back: user, assistant(tool_use), user(tool_result)
  const msgs = requests.at(-1).json.messages;
  assert.equal(msgs.at(-2).content[0].type, 'tool_use');
  assert.equal(msgs.at(-1).content[0].type, 'tool_result');
});

test('provider errors give an honest fallback reply and roll back history', async () => {
  const s = await handleChat({ sessionId: '', text: 'Hi' });
  mode = 'error';
  const r = await handleChat({ sessionId: s.sessionId, text: 'Hello again' });
  assert.equal(r.error, 'provider_error');
  assert.match(r.reply, /trouble answering/);
  assert.equal(r.enquiry, undefined);
  mode = 'tool';
  const ok = await handleChat({ sessionId: s.sessionId, text: 'Hi' });
  const msgs = requests.at(-1).json.messages;
  assert.equal(msgs.length, 3, 'failed turn was removed from history');
  assert.equal(ok.reply, 'Hello from mock Claude.');
});

test('refusals return a polite message', async () => {
  mode = 'refusal';
  const r = await handleChat({ sessionId: '', text: 'something odd' });
  assert.match(r.reply, /can't help with that/);
  mode = 'tool';
});
