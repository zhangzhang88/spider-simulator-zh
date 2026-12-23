// The kitchen is sent in pieces, because the arcade cannot go on from the middle of a .glb file.
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {getPieces, piece, pieces, PIECE} from '../src/fetch.js'
import {cut, part} from '../tools/pieces.mjs'
console.info = () => {}
const FILE = new Uint8Array(PIECE * 2 + 12345).map((_, i) => i * 7 + (i >> 9)), folder = mkdtempSync(join(tmpdir(), 'pieces-')), name = i => piece('a/kitchen.glb', i)
test.after(() => rmSync(folder, {recursive: true}))
const slice = i => FILE.slice(i * PIECE, (i + 1) * PIECE)
// Every answer starts at the front, whatever was asked. `drop(i, n)`: how much of piece i arrives the n-th time.
function serve(drop) {
  const asked = {}
  globalThis.fetch = async url => {
    const i = Number(url.match(/\.(\d+)\.glb$/)[1]), n = asked[i] = (asked[i] || 0) + 1, all = slice(i), end = drop(i, n) ?? all.length; let at = 0
    if (end < 0) return new Response('', {status: 404})
    return new Response(new ReadableStream({pull(c) { if (at < end) { c.enqueue(all.slice(at, Math.min(at += 1 << 20, end))) } else if (end < all.length) c.error(new TypeError('cut off')); else c.close() }}))
  }
  return asked
}
const same = (a, b) => assert.ok(Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0)

test('the build cuts a file up, and dev hands out the same pieces', () => {
  const path = join(folder, 'kitchen.glb'); writeFileSync(path, FILE); const dev = [0, 1, 2, 3].map(i => part(folder, ['kitchen.glb'], piece('kitchen.glb', i)))
  assert.equal(dev[3], undefined); assert.equal(part(folder, ['kitchen.glb'], 'light.webp'), undefined); cut(folder, ['kitchen.glb', 'missing.glb'])
  assert.deepEqual(readdirSync(folder).sort(), ['kitchen.0.glb', 'kitchen.1.glb', 'kitchen.2.glb']); assert.equal(pieces(FILE.length), 3)
  for (let i = 0; i < 3; i++) { same(readFileSync(piece(path, i)), slice(i)); same(dev[i], slice(i)) }
})
test('the pieces come together as the file, and every byte counts once', async () => {
  const asked = serve(() => {}); let bytes = 0; same(await getPieces('a/kitchen.glb', {whole: FILE.length, onBytes: n => bytes += n}), FILE); assert.equal(bytes, FILE.length); assert.deepEqual(asked, {0: 1, 1: 1, 2: 1})
})
test('a lost connection costs one piece, and the player is told until all of them go on', async () => {
  const asked = serve((i, n) => i === 1 && n < 3 ? PIECE * .7 : undefined), waits = []; let bytes = 0
  same(await getPieces('a/kitchen.glb', {whole: FILE.length, rest: 1, onBytes: n => bytes += n, onWait: w => waits.push(w)}), FILE)
  assert.equal(bytes, FILE.length); assert.deepEqual(asked, {0: 1, 1: 3, 2: 1}); assert.ok(waits.includes(true)); assert.equal(waits.at(-1), false)
})
test('a missing piece fails, and no more are asked for', async () => {
  const asked = serve(i => i === 0 ? -1 : undefined); await assert.rejects(getPieces('a/kitchen.glb', {whole: FILE.length, rest: 1, hands: 1}), /404/); assert.deepEqual(asked, {0: 1})
})
test('a file that was not there when the game was built is not taken for an empty one', async () => { serve(() => {}); await assert.rejects(getPieces('a/world.glb', {whole: 0}), /Missing.*world\.glb/) })
