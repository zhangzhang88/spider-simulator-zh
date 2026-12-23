// Sharpness is given up only when it helps, and comes back.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createPace} from '../src/pace.js'
const run = (pace, frames, ms) => { let q = 1, least = 1; for (let i = 0; i < frames; i++) { q = pace(typeof ms === 'function' ? ms(q, i) : ms); least = Math.min(least, q) } return {q, least} }
test('a good machine at 60 a second stays sharp', () => { assert.equal(run(createPace(), 6000, 16.7).least, 1) })
test('after one slow second it gets sharp again at 60 a second', () => { const p = createPace(); assert.ok(run(p, 60, 40).q < 1); assert.equal(run(p, 60 * 90, 16.7).q, 1) })
test('a screen held at 30 a second ends up sharp', () => { const p = createPace(); run(p, 600, 33.3); let sum = 0; for (let i = 0; i < 3000; i++) sum += p(33.3); assert.ok(sum / 3000 > .97, 'on average ' + sum / 3000) })
test('a slow graphics card gets a smaller picture and keeps it', () => { const p = createPace(), cost = q => 6 + 26 * q * q; run(p, 900, cost); const r = run(p, 3600, cost); assert.ok(cost(r.q) < 21, 'still slow at ' + r.q); assert.ok(r.q > .55) })
test('a very slow one goes to the smallest', () => { assert.equal(run(createPace(), 1500, q => 10 + 90 * q * q).q, .5) })
