'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..', '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('DOC-01 README explains exact database migration order including the AI performance migration', () => {
  const readme = read('README.md');
  assert.match(readme, /005_ai_assistant_performance\.sql/);
  assert.match(readme, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(readme, /Never commit it/);
});

test('DOC-02 README explicitly states the assistant is not model-trained on customer data', () => {
  const readme = read('README.md');
  assert.match(readme, /not fine-tuned or trained on customer data/i);
  assert.match(readme, /role-visible task context/i);
  assert.match(readme, /no dedicated `projects` table/i);
});

test('DOC-03 the five-area review report documents passed and blocked test scope', () => {
  const report = read('docs/qa/FIVE-AREA-SECURITY-UI-DATABASE-AI-REVIEW.md');
  for (const section of ['UI', 'Security', 'Database', 'System', 'Documentation']) assert.match(report, new RegExp(section, 'i'));
  assert.match(report, /No live customer Supabase project was contacted/i);
  assert.match(report, /they are not counted as passes/i);
});

test('DOC-04 database guide distinguishes static review from live RLS verification', () => {
  const docs = read('docs/DATABASE-SETUP.md');
  assert.match(docs, /not executed in the build environment/i);
  assert.match(docs, /005_ai_assistant_performance\.sql/);
});
