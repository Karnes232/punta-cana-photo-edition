const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../functions/submission-created-background');
const originalFetch = global.fetch;
const originalEndpoint = process.env.SERTUIN_LEADS_RECEIVER_URL;
after(() => { global.fetch = originalFetch; if (originalEndpoint === undefined) delete process.env.SERTUIN_LEADS_RECEIVER_URL; else process.env.SERTUIN_LEADS_RECEIVER_URL = originalEndpoint; });
test('verified leads preserve attribution; retries accept duplicates; failures remain retryable', async () => {
  process.env.SERTUIN_LEADS_RECEIVER_URL = 'https://script.google.com/macros/s/test/exec?key=' + 'x'.repeat(64);
  const payload = { id: 'test-id', form_name: 'wedding-planner', data: { name: 'Synthetic test', utm_source: 'google', utm_campaign: 'test' } };
  const event = { body: JSON.stringify({ payload }) };
  let calls = 0;
  global.fetch = async (_url, options) => {
    calls++;
    assert.deepEqual(JSON.parse(options.body), payload);
    assert.equal(options.redirect, 'follow');
    return { ok: true, json: async () => ({ ok: true }) };
  };
  await handler(event);
  assert.equal(calls, 1);
  await handler({ body: JSON.stringify({ payload: { ...payload, form_name: 'testimonial' } }) });
  await handler({ body: JSON.stringify({ payload: { ...payload, data: { 'bot-field': 'spam' } } }) });
  assert.equal(calls, 1);
  global.fetch = async () => ({ ok: true, json: async () => ({ duplicate: true }) });
  await handler(event);
  for (const response of [{ ok: false }, { ok: true, json: async () => ({ ignored: true }) }, { ok: true, json: async () => { throw new Error('private response'); } }]) {
    global.fetch = async () => response;
    await assert.rejects(handler(event), { message: 'Lead delivery failed; retry required' });
  }
  global.fetch = async () => { throw new Error('private URL'); };
  await assert.rejects(handler(event), { message: 'Lead delivery failed; retry required' });
  process.env.SERTUIN_LEADS_RECEIVER_URL = 'https://example.com/';
  await assert.rejects(handler(event), /not configured/);
});
