import assert from 'node:assert/strict';
import test from 'node:test';
import { preloadEditor } from '../src/components/editor-loader.js';

test('preloading waits for idle time and can be cancelled', () => {
  let idle;
  let cancelled;
  let loads = 0;
  const scope = {
    requestIdleCallback: callback => { idle = callback; return 7; },
    cancelIdleCallback: id => { cancelled = id; },
  };
  const cancel = preloadEditor(async () => { loads++; }, scope);
  assert.equal(loads, 0);
  idle();
  assert.equal(loads, 1);
  cancel();
  assert.equal(cancelled, 7);
});

test('preloading falls back to a timer and ignores a failed download', async () => {
  let run;
  let cleared;
  let loads = 0;
  const scope = {
    setTimeout: callback => { run = callback; return 9; },
    clearTimeout: id => { cleared = id; },
  };
  const cancel = preloadEditor(async () => { loads++; throw new Error('offline'); }, scope);
  run();
  await new Promise(resolve => setTimeout(resolve, 0)); // An unhandled rejection would fail the test.
  assert.equal(loads, 1);
  cancel();
  assert.equal(cleared, 9);
});
