 'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { geminiReply, normalizedModelId } = require('../../server/gemini-client');

function response(status, body) {
  return new Response(JSON.stringify(body || {}), { status, headers: { 'content-type': 'application/json' } });
}

test('Gemini accepts models/ prefixed IDs and parses a valid text response', async () => {
  const oldFetch = global.fetch;
  const oldNodeEnv = process.env.NODE_ENV;
  const oldBase = process.env.E2M_GEMINI_BASE;
  process.env.NODE_ENV = 'test';
  process.env.E2M_GEMINI_BASE = 'http://127.0.0.1:9911';
  let calledUrl = '';
  let calledBody = null;
  global.fetch = async (url, options) => {
    calledUrl = String(url); calledBody = JSON.parse(options.body);
    return response(200, { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'You have 2 open tasks.' }] }] });
  };
  try {
    const answer = await geminiReply({ key: 'test-only', model: 'models/gemini-helium' }, 'system rules', [], 'Show my tasks', '[{\"title\":\"Daily report\"}]');
    assert.equal(answer, 'You have 2 open tasks.');
    assert.match(calledUrl, /\/v1beta\/interactions$/);
    assert.equal(calledBody.system_instruction, 'system rules');
    assert.equal(calledBody.generation_config.max_output_tokens, 1100);
    assert.equal(calledBody.store, false);
    assert.equal(calledBody.input[0].type, 'user_input');
    assert.match(calledBody.input[0].content[0].text, /untrusted reference data/);
  } finally {
    global.fetch = oldFetch;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNodeEnv;
    if (oldBase === undefined) delete process.env.E2M_GEMINI_BASE; else process.env.E2M_GEMINI_BASE = oldBase;
  }
});

test('Gemini retries a retired configured model once with the current default', async () => {
  const oldFetch = global.fetch;
  const oldNodeEnv = process.env.NODE_ENV;
  const oldBase = process.env.E2M_GEMINI_BASE;
  process.env.NODE_ENV = 'test'; process.env.E2M_GEMINI_BASE = 'http://127.0.0.1:9912';
  const urls = [];
  const models = [];
  global.fetch = async (url, options) => {
    urls.push(String(url));
    models.push(JSON.parse(options.body).model);
    if (urls.length === 1) return response(404, { error: { message: 'do not expose' } });
    return response(200, { status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'Fallback works.' }] }] });
  };
  try {
    const answer = await geminiReply({ key: 'test-only', model: 'gemini-2.5-flash-lite' }, 'system', [], 'Show my tasks');
    assert.equal(answer, 'Fallback works.');
    assert.equal(urls.length, 2);
    assert.deepEqual(models, ['gemini-2.5-flash-lite', 'gemini-helium']);
    assert.match(urls[1], /\/v1beta\/interactions$/);
  } finally {
    global.fetch = oldFetch;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNodeEnv;
    if (oldBase === undefined) delete process.env.E2M_GEMINI_BASE; else process.env.E2M_GEMINI_BASE = oldBase;
  }
});

test('Gemini quota and authorization failures return safe actionable errors, not upstream payloads', async () => {
  const oldFetch = global.fetch;
  const oldNodeEnv = process.env.NODE_ENV;
  const oldBase = process.env.E2M_GEMINI_BASE;
  process.env.NODE_ENV = 'test'; process.env.E2M_GEMINI_BASE = 'http://127.0.0.1:9913';
  global.fetch = async () => response(429, { error: { message: 'sensitive upstream detail' } });
  try {
    await assert.rejects(() => geminiReply({ key: 'test-only', model: 'gemini-helium' }, 'system', [], 'Show my tasks'), (err) => {
      assert.equal(err.status, 429);
      assert.equal(err.message.includes('sensitive upstream detail'), false);
      return true;
    });
  } finally {
    global.fetch = oldFetch;
    if (oldNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oldNodeEnv;
    if (oldBase === undefined) delete process.env.E2M_GEMINI_BASE; else process.env.E2M_GEMINI_BASE = oldBase;
  }
});

test('Gemini model IDs reject URL/path injection', () => {
  assert.equal(normalizedModelId('models/gemini-helium'), 'gemini-helium');
  assert.equal(normalizedModelId('../other-host'), null);
  assert.equal(normalizedModelId('https://example.com'), null);
});
