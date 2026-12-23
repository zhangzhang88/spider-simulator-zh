// Pictures leave main memory once the graphics card has them, and come back from the packed file after a reset.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createPictures, owner, packed, plain} from '../src/pictures.js'

const tick = () => new Promise(r => setTimeout(r, 1)), slowly = () => new Promise(r => setTimeout(r, 15))
// A card that takes what is there at that moment, and pictures whose data is their own name.
function table(n, slow = tick) {
  const card = new Map(), live = {now: 0, most: 0}, list = Array.from({length: n}, (_, i) => {
    const texture = {name: 'p' + i, mipmaps: []}, p = packed(texture, {arrayBuffer: async () => { live.most = Math.max(live.most, ++live.now); await slow(i); return i }}, async k => ({format: 7, mipmaps: [{data: `p${k}.0`}, {data: `p${k}.1`}]}))
    return {...p, drop() { live.now--; p.drop() }, waste() { live.now-- }}
  })
  const send = t => { const data = t.mipmaps.map(m => m.data); assert.ok(data.length && data.every(Boolean) && t.format === 7 && t.needsUpdate, t.name + ' was sent empty'); card.set(t.name, data.join()) }
  return {card, live, list, send: createPictures(list, send), kept: () => list.filter(p => p.texture.mipmaps.some(m => m.data)).length}
}
const full = (t, n) => { assert.equal(t.card.size, n); for (const [k, v] of t.card) assert.equal(v, `${k}.0,${k}.1`); assert.equal(t.kept(), 0); assert.equal(t.live.now, 0) }

test('every picture is sent, one per pause, and then nothing of it stays', async () => {
  const t = table(9), told = []; let pauses = 0, busy = 0
  assert.equal(await t.send(async () => { pauses++; assert.equal(++busy, 1); await tick(); busy-- }, n => told.push(n)), true)
  full(t, 9); assert.equal(pauses, 9); assert.deepEqual(told, Array.from({length: 9}, (_, i) => (i + 1) / 9))
})
test('only a few are ever unpacked at once, also when the card is slow', async () => {
  const t = table(20); await t.send(() => new Promise(r => setTimeout(r, 4))); full(t, 20); assert.ok(t.live.most <= 4, t.live.most + ' at once')
})
test('after a reset all of them come back', async () => {
  const t = table(20); await t.send(); t.card.clear(); assert.equal(await t.send(), true); full(t, 20)
})
test('a second reset halfway starts anew, and only that one gets to the end', async () => {
  const t = table(20); await t.send(); t.card.clear(); const one = t.send(); await tick(); await tick()
  t.card.clear(); const two = t.send(); assert.equal(await one, false); assert.equal(await two, true); full(t, 20)
})
test('also right after a reset only a few are unpacked at once, and one goes per pause', async () => {
  const t = table(20, () => new Promise(r => setTimeout(r, 5))); let busy = 0; const pause = async () => { assert.equal(++busy, 1); await tick(); busy-- }
  const one = t.send(pause); await new Promise(r => setTimeout(r, 8)); t.card.clear(); const two = t.send(pause), three = t.send(pause)
  assert.deepEqual([await one, await two, await three], [false, false, true]); full(t, 20); assert.ok(t.live.most <= 4, t.live.most + ' at once')
})
test('a reset while they are sent for the first time leaves the rest to that reset', async () => {
  const t = table(20); let n = 0, back; assert.equal(await t.send(async () => { if (++n === 5) { t.card.clear(); back = t.send() } await tick() }), false)
  assert.equal(await back, true); assert.equal(n, 5); full(t, 20)
})
test('a bitmap is closed once it is sent, and also when it comes too late', async () => {
  let open = 0, made = 0; const texture = {}, send = createPictures([plain(texture, 'file', async from => { await slowly(); open++; made++; return {from, close() { open-- }} })], t => assert.equal(t.image.from, 'file'))
  await send(); assert.equal(open, 0); const one = send(); await tick(); const two = send(); assert.deepEqual([await one, await two], [false, true]); assert.equal(made, 3); assert.equal(open, 0)
})
test('a picture that cannot be read is reported, but not by a turn that is over', async () => {
  let bad = true; const t = table(6, async i => { const b = bad; await new Promise(r => setTimeout(r, i === 3 ? 20 : 1)); if (b && i === 3) throw new Error('gone') })
  await assert.rejects(t.send(), /gone/); const one = t.send(); await tick(); bad = false; const two = t.send(); assert.equal(await one, false); assert.equal(await two, true)
})
test('once a picture cannot be read, the rest is left alone', async () => {
  let asked = 0; const t = table(20, async i => { asked++; await tick(); if (i === 2) throw new Error('gone') }); await assert.rejects(t.send(), /gone/)
  const sent = t.card.size, before = asked; await new Promise(r => setTimeout(r, 40)); assert.equal(asked, before); assert.equal(t.card.size, sent); assert.equal(t.kept(), 0)
})
test('the memory of a picture is given back at once, sent or too late', {skip: !ArrayBuffer.prototype.transfer}, async () => {
  const made = [], texture = {mipmaps: []}, decode = async () => { await slowly(); const mipmaps = [64, 16].map(n => ({data: new Uint8Array(n)})); made.push(...mipmaps.map(m => m.data)); return {mipmaps} }
  const send = createPictures([packed(texture, {arrayBuffer: async () => 0}, decode)], t => assert.deepEqual(t.mipmaps.map(m => m.data.length), [64, 16]))
  const one = send(); await tick(); const two = send(); assert.deepEqual([await one, await two], [false, true]); assert.equal(made.length, 4); assert.ok(made.every(d => d.buffer.byteLength === 0))
})
test('a texture keeps the colours the kitchen gave it, and otherwise takes those of its file', async () => {
  const put = async colorSpace => { const texture = {colorSpace, mipmaps: []}, p = packed(texture, {arrayBuffer: async () => 0}, async () => ({colorSpace: 'linear', mipmaps: []})); p.place(await p.read()); return texture.colorSpace }
  assert.equal(await put('srgb'), 'srgb'); assert.equal(await put(''), 'linear')
})
test('every texture knows its picture, and so does a copy of it', () => {
  const json = {textures: [{extensions: {KHR_texture_basisu: {source: 1}}}, {source: 0}]}, a = {isCompressedTexture: true, source: {}}, b = {isCompressedTexture: true, source: {}}
  const whose = owner({json, associations: new Map([[a, {textures: 0}], [b, {textures: 1}], [{isMesh: true}, {meshes: 0}]])}); assert.deepEqual([whose(a), whose(b), whose({source: a.source})], [1, 0, 1])
})
test('larger pictures take the place of small ones, and a reset brings back the larger ones', async () => {
  const sent = [], made = ['a', 'b'].map(name => { const t = {name, mipmaps: [], gone: 0, dispose() { this.gone++ }}; return packed(t, {arrayBuffer: async () => 512}, async width => ({image: {width}, mipmaps: [{data: new Uint8Array(4)}]})) })
  const send = createPictures(made, t => sent.push(t.name + t.image.width)); await send(); assert.deepEqual(sent.splice(0).sort(), ['a512', 'b512'])
  const told = []; made[1].file = {arrayBuffer: async () => 1024}; await send(undefined, n => told.push(n), [made[1]]); assert.deepEqual(sent.splice(0), ['b1024']); assert.deepEqual(told, [1])
  assert.deepEqual(made.map(p => p.texture.gone), [0, 1], 'only a new size needs a new place on the card'); await send(); assert.deepEqual(sent.sort(), ['a512', 'b1024'])
})
test('larger pictures that arrive while a reset is being repaired wait for it, and a reset stops them', async () => {
  const t = table(20), some = t.list.slice(0, 5); await t.send(); t.card.clear()
  const back = t.send(), more = t.send(undefined, undefined, some); assert.deepEqual([await back, await more], [true, true]); full(t, 20)
  const late = t.send(undefined, undefined, some); await tick(); t.card.clear(); const again = t.send(); assert.deepEqual([await late, await again], [false, true]); full(t, 20)
})
