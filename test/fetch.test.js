// The kitchen is 58 MB. It has to arrive over a connection that stops and starts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {get} from '../src/fetch.js'
console.info = () => {}
const FILE = Uint8Array.from({length: 1000}, (_, i) => i * 7)
// `plan` says for each request what happens: stop after `cut` bytes by failing or going silent, or answer with a status.
function serve(plan, ranges = true) {
  const asked = []
  globalThis.fetch = async (url, {signal, headers} = {}) => {
    const step = plan[asked.length] || {}, from = headers ? Number(headers.Range.match(/\d+/)[0]) : 0; asked.push(from)
    if (step.status) return new Response('', {status: step.status}); if (step.dead) throw new TypeError('no network')
    let at = ranges ? from : 0; const end = at + (step.cut ?? Infinity)
    return new Response(new ReadableStream({
      start(c) { signal.addEventListener('abort', () => c.error(signal.reason)) },
      pull(c) {
        if (at >= end) { if (step.silent) return new Promise(() => {}); c.error(new TypeError('cut off')); return }
        if (at >= (step.short ?? FILE.length)) { c.close(); return }
        const next = Math.min(at + 100, end, FILE.length); c.enqueue(FILE.slice(at, next)); at = next
      }
    }), {status: from && ranges ? 206 : 200})
  }
  return asked
}
async function fetched(options) { let bytes = 0; const waits = []; const all = await get('x', {whole: 1000, stall: 40, rest: 1, onBytes: n => bytes += n, onWait: w => waits.push(w), ...options}); assert.deepEqual(new Uint8Array(all), FILE); assert.equal(bytes, 1000); return waits }

test('a cut download goes on from where it stopped', async () => { const asked = serve([{cut: 300}, {cut: 200}]); await fetched(); assert.deepEqual(asked, [0, 300, 500]) })
test('one that goes silent is asked for again, and the player is told', async () => { const asked = serve([{cut: 400, silent: true}]); assert.deepEqual((await fetched()).slice(-2), [true, false]); assert.deepEqual(asked, [0, 400]) })
test('a server that cannot go on from the middle sends it all, and no byte counts twice', async () => { serve([{cut: 300}], false); await fetched() })
test('one that refuses the middle is asked for all of it', async () => { const asked = serve([{cut: 300}, {status: 416}]); await fetched(); assert.deepEqual(asked, [0, 300, 0]) })
test('pieces that do not fit together are thrown away', async () => {
  const asked = serve([{cut: 300}]), real = globalThis.fetch; let n = 0
  globalThis.fetch = async (...a) => { const r = await real(...a); return ++n === 2 ? new Response(FILE.slice(0, 50), {status: 206}) : r }
  await fetched(); assert.equal(asked.at(-1), 0)
})
test('a missing file fails at once, a dead connection after five tries', async () => {
  let asked = serve([{status: 404}]); await assert.rejects(fetched()); assert.equal(asked.length, 1)
  asked = serve(Array(9).fill({dead: true})); await assert.rejects(fetched()); assert.equal(asked.length, 5)
})
test('one that ends early without saying so is asked for again', async () => { const asked = serve([{short: 600}]); await fetched(); assert.deepEqual(asked, [0, 0]) })
test('a file that is another size every time is taken as it is', async () => { const asked = serve([]); await get('x', {whole: 1234, rest: 1}); assert.deepEqual(asked, [0, 0]) })
test('a file whose size is not known, or longer than thought, comes whole', async () => { for (const whole of [undefined, 640]) { serve([]); assert.deepEqual(new Uint8Array(await get('x', {whole, rest: 1})), FILE) } })
