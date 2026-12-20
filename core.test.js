const test = require('node:test');
const assert = require('node:assert/strict');
const { getAIConfig } = require('../src/ai/provider');
const { initialDifficultyState, buildHint, recordDeductionAttempt } = require('../src/engine/adaptive');
const catalog = require('../src/case-catalog');

test('AI adapter accepts provider-independent environment settings', () => {
  const config = getAIConfig({ AI_PROVIDER: 'custom', AI_BASE_URL: 'https://example.test/v1/', AI_API_KEY: 'secret', AI_MODEL: 'model-x' });
  assert.equal(config.provider, 'custom');
  assert.equal(config.baseUrl, 'https://example.test/v1');
  assert.equal(config.apiKey, 'secret');
  assert.equal(config.model, 'model-x');
});

test('adaptive assistance escalates only after repeated failed deductions', () => {
  const state = { clues: [], difficulty: initialDifficultyState() };
  recordDeductionAttempt(state, false);
  assert.equal(state.difficulty.hintLevel, 0);
  recordDeductionAttempt(state, false);
  assert.equal(state.difficulty.hintLevel, 1);
});

test('adaptive hints do not depend on or alter canonical case truth', () => {
  const state = { clues: ['untouched-boat'], difficulty: { ...initialDifficultyState(), hintLevel: 1 } };
  const result = buildHint(state, { hints: [{ text: 'one' }, { text: 'two' }] });
  assert.equal(result.hint, 'two');
  assert.equal(state.clues.length, 1);
});

test('launch catalog contains exactly seven cases and only one playable starter case', () => {
  assert.equal(catalog.length, 7);
  assert.equal(catalog.filter(c => c.status === 'playable').length, 1);
});
