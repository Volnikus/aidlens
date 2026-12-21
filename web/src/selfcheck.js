// Run with: node src/selfcheck.js — checks the tour's scroll maths.
import assert from 'node:assert/strict';
import { CHAPTERS, STEPS, stepAt, progressAt } from './chapters.js';

assert.equal(STEPS, CHAPTERS.length + 1);
assert.equal(stepAt(0), 0);
assert.equal(stepAt(1), STEPS);
assert.equal(stepAt(2), STEPS);
for (let i = 0; i <= STEPS; i++) assert.ok(Math.abs(stepAt(progressAt(i)) - i) < 1e-9, `step ${i}`);
for (const c of CHAPTERS) assert.ok(c.id && c.title && c.facts.length === 3, c.id);
console.log('ok');
