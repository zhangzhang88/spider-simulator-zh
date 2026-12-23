// The loading line, with a page of cardboard.
import test from 'node:test'
import assert from 'node:assert/strict'

const things = {}, thing = () => { const set = new Set(); return {style: {}, textContent: '', disabled: true, offsetWidth: 100, set, classList: {add: (...k) => k.forEach(c => set.add(c)), remove: (...k) => k.forEach(c => set.delete(c))}, attributes: {}, setAttribute(k, v) { this.attributes[k] = v }, closest: () => null} }
globalThis.document = {querySelector: s => things[s] ??= thing()}
const {createWait} = await import('../src/wait.js')
const fresh = () => { for (const k of Object.keys(things)) delete things[k]; return createWait() }, percent = () => parseInt(things['#percent'].textContent)

test('the number follows what has arrived, never goes back and never says a hundred', () => {
  const w = fresh(), seen = []; for (let i = 0; i < 600; i++) { w.bytes = Math.min(1, i / 200); if (i === 100) w.bytes = 0; for (const k in w.jobs) w.jobs[k] = Math.max(0, Math.min(1, (i - 200) / 100)); w.step(1 / 60); seen.push(percent()) }
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b)); assert.equal(seen[0], 0); assert.equal(seen.at(-1), 99); assert.equal(things['#wait'].attributes['aria-valuenow'], 99)
})
test('it creeps on while nothing arrives, but never far ahead of what is there', () => {
  const w = fresh(); w.bytes = .5; for (let i = 0; i < 120; i++) w.step(1 / 60); const was = percent(); for (let i = 0; i < 120; i++) w.step(1 / 60); assert.ok(percent() > was)
  for (let i = 0; i < 3600; i++) w.step(1 / 60); assert.ok(percent() <= Math.round(100 * w.all) + 5, percent() + '%')
})
test('it says what it waits for', () => {
  const w = fresh(), says = () => { w.step(1 / 60); return things['#stage'].textContent }
  assert.equal(says(), 'Laying the table'); w.late = true; assert.equal(says(), 'Slow connection, still trying'); w.late = false; assert.equal(says(), 'Laying the table'); w.bytes = 1; assert.equal(says(), 'Opening the curtains')
})
test('the buttons work once it is done, and after a failure only the one that tries again', () => {
  let w = fresh(); document.querySelector('#open'); w.fail(); assert.ok(w.failed && things['#go'].set.has('ready') && !things['#play'].disabled && things['#open'].disabled)
  w = fresh(); w.done(); assert.ok(!w.failed && things['#go'].set.has('ready') && !things['#play'].disabled && !things['#open'].disabled)
})
