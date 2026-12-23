// The rules of a round, without a page, a camera or a graphics card.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {blank, take, run, fade, hunted, ROUND} from '../src/round.js'

const round = more => ({...blank(), nest: new Vector3(), ...more}), STEP = 1 / 60
const wait = (g, seconds, each = () => {}) => { for (let t = 0; t < seconds; t += STEP) { run(g, STEP); if (each(t) === false) return t } }

test('catches in a row are worth more, up to eight times, and double in the air', () => {
  const g = round(), points = Array.from({length: 10}, () => take(g, false, 0).points); assert.deepEqual(points, [100, 200, 300, 400, 500, 600, 700, 800, 800, 800])
  assert.equal(g.score, 5200); assert.equal(g.caught, 10); assert.equal(take(round(), true, .03).points, 200)
})
test('a row of catches ends after eight seconds without one', () => {
  const g = round(); take(g, false, 0); const at = wait(g, 20, () => g.combo > 0); assert.ok(Math.abs(at - 8) < .05, 'ended after ' + at); take(g, false, 0); assert.equal(g.combo, 1)
})
test('a catch gives three seconds back, never more than a full round', () => {
  const g = round(); take(g, false, 0); assert.equal(g.time, ROUND); g.time = 20; take(g, false, 0); assert.equal(g.time, 23)
})
test('only a longer leap through the air is a record', () => {
  const g = round(); assert.ok(!take(g, true, .04).record, 'too short to mention'); assert.ok(take(g, true, .07).record); assert.ok(!take(g, true, .07).record); assert.ok(!take(g, false, .3).record); assert.equal(g.longest, .07)
})
test('every second ticks once and the last one ends the round', () => {
  const g = round(), seen = []; let out; wait(g, ROUND + 1, () => { const r = run(g, 0); assert.ok(!r.ticked); out = r.out; return !out })
  assert.ok(out); const h = round(); for (let i = 0; i < ROUND * 60 + 5; i++) { const r = run(h, STEP); if (r.ticked) seen.push([r.shown, r.late]) }
  assert.deepEqual(seen.map(s => s[0]), Array.from({length: ROUND + 1}, (_, i) => ROUND - i)); assert.equal(seen.filter(s => s[1]).length, 11)
})
test('the clock waits while the first round teaches, but not for ever', () => {
  const g = round({lesson: 1}); wait(g, 5); assert.equal(g.time, ROUND); g.lesson = 41; wait(g, 5); assert.ok(g.time < ROUND - 4.9)
})
test('the swatter comes for one that stays, not for one that moves, and faster later on', () => {
  const pace = (elapsed, move) => { const g = round({elapsed}), p = new Vector3(); for (let t = 0; t < 12; t += STEP) { if (move) p.x += .2 * STEP; const v = hunted(g, STEP, p, () => true); if (v) return [t, v] } return null }
  assert.equal(pace(0), null, 'before thirteen seconds'); assert.equal(pace(60, true), null, 'it kept moving')
  const [early, slow] = pace(20), [late, fast] = pace(100); assert.ok(late < early && fast > slow, `${early} ${slow} ${late} ${fast}`)
  const g = round({elapsed: 60}); for (let i = 0; i < 900; i++) assert.equal(hunted(g, STEP, g.nest, () => false), 0, 'under cover')
})
test('the end lasts longer for one that was swatted', () => {
  const last = reason => { const g = round({over: 1e-6, reason}); let t = 0; while (!fade(g, STEP, STEP)) t += STEP; assert.ok(g.grey > .7); return t }
  assert.ok(Math.abs(last('time') - 2.4) < .05); assert.ok(Math.abs(last('swat') - 3.2) < .05)
})
