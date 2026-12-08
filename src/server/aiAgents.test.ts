import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCleanAiError,
  generateWithModelFallback,
  isTransientAvailabilityError,
} from './aiAgents.ts';

test('isTransientAvailabilityError identifies 503 high-demand and 429 spikes', () => {
  assert.equal(
    isTransientAvailabilityError(
      new Error(
        '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
      )
    ),
    true
  );
  assert.equal(isTransientAvailabilityError(new Error('429 RESOURCE_EXHAUSTED')), true);
  assert.equal(isTransientAvailabilityError(new Error('API_KEY_INVALID')), false);
});

test('formatCleanAiError extracts inner message from JSON error payloads', () => {
  const err = formatCleanAiError(
    new Error(
      '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}'
    )
  );
  assert.match(err.message, /AI model temporarily experiencing high demand/);
  assert.doesNotMatch(err.message, /"status":"UNAVAILABLE"/);
});

test('generateWithModelFallback falls back to gemini-3.1-flash-lite when primary hits 503', async () => {
  const attemptedModels: string[] = [];
  const result = await generateWithModelFallback('gemini-4-hydrogen', async (model) => {
    attemptedModels.push(model);
    if (model === 'gemini-4-hydrogen') {
      throw new Error(
        '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}'
      );
    }
    return `ok-from-${model}`;
  });

  assert.equal(result, 'ok-from-gemini-3.1-flash-lite');
  assert.ok(attemptedModels.includes('gemini-4-hydrogen'));
  assert.ok(attemptedModels.includes('gemini-3.1-flash-lite'));
});
