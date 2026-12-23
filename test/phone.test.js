// Phones get smaller pictures of the same kitchen, and computers never do.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, statSync} from 'node:fs'
import {NodeIO} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {MeshoptDecoder} from 'meshoptimizer'
import {isPhone, LOOKS, files, more} from '../src/phone.js'
import {open, pack, rest, smaller, taller, where} from '../src/ktx.js'
import {kinds, largest} from '../tools/split.mjs'

await MeshoptDecoder.ready
const root = (await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder': MeshoptDecoder}).read('public/data/kitchen.glb')).getRoot()
const load = f => { const b = new Uint8Array(readFileSync('public/data/' + f)).buffer; return where(b).map(([from, to]) => new Uint8Array(b, from, to - from)) }, steps = [1, 2, 3].map(n => load(`pictures-${n}.bin`))
const picture = (n, look) => [...look.first, ...look.later].slice(1).reduce((p, s) => taller(p, steps[s - 1][n]), steps[0][n]), size = file => Math.max(...[20, 24].map(o => new DataView(file.buffer, file.byteOffset).getUint32(o, true)))

test('a finger gets the phone version, a mouse the full one, and the address can ask for either', () => {
  assert.equal(isPhone('', true), true); assert.equal(isPhone('', false), false)
  assert.equal(isPhone('?phone=0', true), false); assert.equal(isPhone('?phone=1', false), true)
})
test('the full version is the full version', () => {
  assert.deepEqual(LOOKS.full, {from: '', first: [1, 2], later: [3], dpr: 1.75, samples: 4, sun: 4096, close: 2048, film: 512})
  assert.deepEqual(files(LOOKS.full), ['kitchen.glb', 'pictures-1.bin', 'pictures-2.bin', 'light.webp', 'sky.webp', 'probes.bin']); assert.deepEqual(more(LOOKS.full), ['pictures-3.bin'])
})
test('a phone needs less than 12 MB before the curtains open, and less than 20 in all', () => {
  const mb = list => list.reduce((n, f) => n + statSync('public/data/' + f).size, 0) / 1e6, look = LOOKS.phone
  assert.ok(mb(files(look)) < 12, mb(files(look)).toFixed(1) + ' MB'); assert.ok(mb([...files(look), ...more(look)]) < 20)
})
test('every texture has its picture, and on a phone none is larger than it may be', () => {
  // One picture can be in several places. Then the most demanding one decides.
  const most = new Map(), number = t => new DataView(t.getImage().slice().buffer).getUint32(0, true)
  for (const m of root.listMaterials()) for (const [t, kind] of kinds(m)) most.set(number(t), Math.max(most.get(number(t)) || 0, largest(m.getName(), kind)))
  for (const [n, limit] of most) { const px = size(picture(n, LOOKS.phone)); assert.ok(px <= limit, `picture ${n} has ${px}, not ${limit}`); assert.ok(px >= size(steps[0][n]) && size(picture(n, LOOKS.full)) >= px) }
  assert.deepEqual([...most.keys()].sort((a, b) => a - b), steps[0].map((_, i) => i)); assert.ok(steps.every(s => s.length === steps[0].length))
})
test('a picture taken apart and put together again is the same, byte for byte', () => {
  const whole = steps[0].map((_, n) => picture(n, LOOKS.full)).sort((a, b) => b.length - a.length)[0], count = open(whole).sizes.length; assert.ok(count > 4)
  const same = (a, b) => assert.ok(Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0)
  same(taller(taller(smaller(whole, 3), rest(whole, 1, 3)), rest(whole, 0, 1)), whole); same(taller(smaller(whole, 1), rest(whole, 0, 1)), whole); same(taller(whole, new Uint8Array(0)), whole)
  assert.equal(size(smaller(whole, 1)) * 2, size(whole)); assert.equal(smaller(whole, 0), whole)
  const box = pack([whole, new Uint8Array(0), whole.slice(0, 9)]).buffer; assert.deepEqual(where(box).map(([from, to]) => to - from), [whole.length, 0, 9]); same(new Uint8Array(box, ...where(box).slice(0, 1).map(([from, to]) => [from, to - from])[0]), whole)
})
