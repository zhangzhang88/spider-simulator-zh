// Downloads that survive a bad connection. When nothing arrives for a while the request is dropped and
// asked for again, from where it stopped if the server can do that, from the start if it cannot.
const STALL = 20000, TRIES = 5, REST = 1000 // ms; tries in a row that bring nothing; ms, doubled each time
const pause = ms => new Promise(r => setTimeout(r, ms))

// onBytes(n): n new bytes. Bytes that come a second time are not counted twice.
// onWait(true) when it has to ask again, onWait(false) when bytes come in again. `whole` is the size, if known.
export async function get(url, {onBytes = () => {}, onWait = () => {}, whole = 0, stall = STALL, rest = REST} = {}) {
  let all = new Uint8Array(whole), size = 0, counted = 0, idle = 0, resume = true, odd = 0
  for (;;) {
    const before = counted, from = resume ? size : 0, stop = new AbortController(); let timer
    const watch = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(new Error('Nothing came in from ' + url)), stall) }
    try {
      watch()
      const r = await fetch(url, {signal: stop.signal, ...(from && {headers: {Range: `bytes=${from}-`}})})
      if (!r.ok) throw Object.assign(new Error(`${r.status} for ${url}`), {final: !from && r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429})
      if (!from || r.status !== 206) size = 0
      const reader = r.body.getReader()
      for (;;) {
        watch(); const {done, value} = await reader.read(); if (done) break
        if (size + value.length > all.length) { const more = new Uint8Array(Math.max(size + value.length, all.length * 2)); more.set(all.subarray(0, size)); all = more }
        all.set(value, size); size += value.length
        if (size > counted) { if (counted === before) onWait(false); onBytes(size - counted); counted = size }
      }
      // Not the size it was packed at: cut short on the way, or pieces that do not fit. The same size twice is how the server has it.
      if (whole && size !== whole && size !== odd) { odd = from ? 0 : size; size = 0; throw new Error('Not the right size: ' + url) }
      return size === all.length ? all.buffer : all.slice(0, size).buffer
    } catch (e) {
      idle = counted > before ? 0 : idle + 1; if (e.final || idle >= TRIES) throw e
      resume = !from || counted > before // a server that will not go on from the middle is asked for all of it
      console.info('Asking again:', e.message); onWait(true); await pause(rest * 2 ** idle)
    } finally { clearTimeout(timer) }
  }
}

// A server that packs a file while it sends it cannot go on from the middle, and the arcade does that to .glb files.
// So the kitchen is cut into pieces when the game is built (tools/pieces.mjs), and a lost connection costs one piece.
export const PIECE = 2 * 1024 * 1024
export const pieces = size => Math.ceil(size / PIECE), piece = (url, i) => url.replace(/(?=\.\w+$)/, '.' + i)
export async function getPieces(url, {whole, onWait = () => {}, hands = 3, ...how}) {
  if (!whole) throw new Error('Missing when the game was built: ' + url)
  const all = new Uint8Array(whole), left = Array.from({length: pieces(whole)}, (_, i) => i), late = new Set(); let failed = false
  await Promise.all(Array.from({length: hands}, async () => {
    while (left.length && !failed) try {
      const i = left.shift(), size = Math.min(PIECE, whole - i * PIECE)
      const got = await get(piece(url, i), {...how, whole: size, onWait: w => { late[w ? 'add' : 'delete'](i); onWait(late.size > 0) }})
      if (got.byteLength !== size) throw new Error('Not the right size: ' + piece(url, i))
      all.set(new Uint8Array(got), i * PIECE); got.transfer?.(0) // gives its memory back at once
    } catch (e) { failed = true; throw e }
  }))
  return all.buffer
}
