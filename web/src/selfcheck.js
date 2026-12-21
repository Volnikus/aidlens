// Run with: node src/selfcheck.js — checks the tour's scroll maths.
import assert from 'node:assert/strict';
import { KEYS, CHAPTERS, indexAt, progressAt } from './chapters.js';

assert.equal(indexAt(0), 0);
assert.ok(Math.abs(indexAt(1) - (KEYS.length - 1)) < 1e-9);
for (let i = 0; i < KEYS.length; i++) assert.ok(Math.abs(indexAt(progressAt(i)) - i) < 1e-9, `key ${i}`);
let prev = -1;
for (let u = 0; u <= 1; u += 0.001) { const s = indexAt(u); assert.ok(s >= prev - 1e-9, 'monotonic'); prev = s; }
for (const ch of CHAPTERS) assert.ok(ch.first >= 0 && ch.last >= ch.first, ch.id);
console.log('ok');
