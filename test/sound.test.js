// What the player hears of the flies: nothing while they sit, and each one from where it is.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createAudio, heard} from '../src/audio.js'

// Just enough of a sound card to read the settings back.
const made = [], param = () => ({value: 0, setValueAtTime(v) { this.value = v }, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime(v) { this.value = v }})
class Card {
  currentTime = 0; sampleRate = 800; state = 'suspended'; destination = {}
  resume() { this.state = 'running' } suspend() { this.state = 'suspended' }
  createBuffer(c, n) { return {getChannelData: () => new Float32Array(n)} }
}
for (const kind of ['Gain', 'DynamicsCompressor', 'Convolver', 'Oscillator', 'BiquadFilter', 'StereoPanner', 'BufferSource']) Card.prototype['create' + kind] = function () {
  const n = {kind, to: [], connect(m) { this.to.push(m); return m }, start() {}, stop() {}}; for (const k of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'ratio']) n[k] = param(); made.push(n); return n
}
const page = globalThis.document = Object.assign(new EventTarget(), {hidden: false}), leave = hidden => { page.hidden = hidden; page.dispatchEvent(new Event('visibilitychange')) }; let card
globalThis.window = {AudioContext: class extends Card { constructor() { super(); card = this } }}
const timers = globalThis.setInterval; globalThis.setInterval = (...a) => { const t = timers(...a); t.unref(); return t }

const audio = createAudio(), fly = (x, z, spread = 1) => ({pos: new T.Vector3(x, 0, z), spread, alive: true, phase: 1})
const sides = () => made.filter(n => n.kind === 'StereoPanner').map(side => ({pan: side.pan.value, loud: made.find(n => n.kind === 'Gain' && n.to.includes(side)).gain.value})).filter(v => v.loud > 1e-6)
function listen(flies, near = .1) { heard.flies = flies; audio.update({fly: near}); return sides() }
heard.ear.identity(); audio.toggle()

test('a fly that sits is silent', () => { assert.equal(listen([fly(.1, -.1, 0)]).length, 0) })
test('a flying one is heard from its own side, and louder when near', () => {
  const [left] = listen([fly(-.2, -.05)]); audio.update({}); const [right] = listen([fly(.2, -.05)]); audio.update({}); const [far] = listen([fly(.9, -.2)]); audio.update({})
  assert.ok(left.pan < -.5 && right.pan > .5, `${left.pan} and ${right.pan}`); assert.ok(far.loud < right.loud * .4 && far.loud > 0, `${far.loud} against ${right.loud}`)
  heard.ear.makeRotationY(Math.PI); audio.update({}); const [turned] = listen([fly(.2, -.05)]); heard.ear.identity(); assert.ok(turned.pan < -.5, 'the listener turned round and the sound did not')
})
test('one that starts up next to you is heard over a crowd far away', () => {
  audio.update({}); const crowd = Array.from({length: 7}, (_, i) => fly(.8 + i * .02, -.3)); listen(crowd); const now = listen([...crowd, fly(-.06, -.05)])
  assert.equal(now.length, 4); assert.ok(now.some(v => v.pan < -.5), 'the near one is missing')
})
test('no flies are heard in the menu, in a pause or after they are caught', () => {
  audio.update({}); const f = fly(.1, 0); assert.equal(listen([f]).length, 1); assert.equal(listen([f], 9).length, 0)
  listen([f]); audio.update({}); assert.equal(sides().length, 0); listen([f]); f.alive = false; assert.equal(listen([f]).length, 0)
})
test('leaving the page silences it, and coming back does not', () => {
  assert.equal(card.state, 'running'); leave(true); assert.equal(card.state, 'suspended', 'it plays on in a hidden tab'); leave(false); assert.equal(card.state, 'running')
  audio.toggle(); leave(true); leave(false); assert.equal(card.state, 'suspended', 'it was switched off'); audio.toggle(); assert.equal(card.state, 'running')
})
test('switched off, the sound card goes to sleep after the fade', async () => {
  audio.toggle(); assert.equal(card.state, 'running', 'cut off before the fade'); await new Promise(r => setTimeout(r, 600)); assert.equal(card.state, 'suspended'); audio.toggle(); assert.equal(card.state, 'running')
})
