// The connection to the arcade's realtime server, protocol version 1: a ticket from the page around the game,
// a room, one state of up to 16 numbers per player, and small events for everybody else. See PROTOCOL.md in owa-realtime.
export const GAME = 'spider-simulator', AGAIN = [1000, 2000, 4000, 8000, 15000], ANSWER = 8000, REPLACED = 4409, FINAL = [REPLACED, 4426, 4503], EVENTS = 18
// What somebody typed or shared as a room, as the server wants it.
export const worldOf = room => String(room ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'breakfast'
const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v), number = id => typeof id === 'string' && /^[0-9a-z]{1,8}$/.test(id) ? parseInt(id, 36) : 0
const player = p => isObject(p) && number(p.id) ? {id: number(p.id), name: String(p.name ?? '').slice(0, 24) || '跳蛛', state: Array.isArray(p.state) ? p.state : []} : null

// A message the game can use, or null.
export function read(text) {
  let m; try { m = JSON.parse(text) } catch { return null }
  if (!isObject(m)) return null
  switch (m.t) {
    case 'welcome': return number(m.id) ? {t: m.t, id: number(m.id), room: String(m.room ?? ''), players: (Array.isArray(m.players) ? m.players : []).map(player).filter(Boolean)} : null
    case 'join': { const p = player(m.player); return p && {t: m.t, player: p} }
    case 'leave': return number(m.id) ? {t: m.t, id: number(m.id)} : null
    case 'event': return number(m.from) && isObject(m.e) ? {t: m.t, from: number(m.from), e: m.e} : null
    case 'snap': return Number.isFinite(m.time) && Array.isArray(m.players) ? {t: m.t, time: m.time, players: m.players.filter(r => Array.isArray(r) && number(r[0])).map(([id, ...s]) => [number(id), s])} : null
    case 'error': return {t: m.t, code: String(m.code ?? '')}
  }
  return null
}

// The clock on the server, read from its snapshots. A message can only be late, never early, so the least late of
// the last few is the one to believe. Small corrections are eased in. Returns how far it jumped, if it had to.
export function createClock(start = 0) {
  let offset = start, set = false; const seen = []
  return {get set() { return set }, at: now => now + offset, forget() { seen.length = 0 },
    hear(time, now) {
      seen.push(time - now); if (seen.length > 64) seen.shift()
      const best = Math.max(...seen), off = best - offset; if (!set || Math.abs(off) > 400) { set = true; offset = best; return off }
      offset += Math.max(-2, Math.min(2, off)); return 0
    }}
}

// A ticket from Open Web Arcade: from its shim in a hosted game, or from the page that frames this one.
export async function ticket(win, {dev = false} = {}) {
  const usable = r => isObject(r) && typeof r.ticket === 'string' && typeof r.server === 'string' && r.server.startsWith('wss://') ? {server: r.server, ticket: r.ticket} : null
  if (dev) { const q = new URLSearchParams(win.location.search), server = q.get('mp'); if (server && /^ws:\/\/(127\.0\.0\.1|localhost)[:/]/.test(server)) return {server, ticket: 'dev:' + (q.get('name') || '跳蛛 ' + Math.floor(Math.random() * 1e4)).slice(0, 24)} }
  if (win.OWA?.realtime?.session) return usable(await Promise.resolve().then(() => win.OWA.realtime.session()).catch(() => null))
  if (win.parent === win) return null
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  return new Promise(done => {
    const end = r => { win.removeEventListener('message', hear); clearTimeout(timer); done(r) }
    const hear = e => { if (e.source === win.parent && isObject(e.data) && e.data.owa === 'realtime-ticket' && e.data.id === id) end(e.data.ok === true ? usable(e.data) : null) }
    const timer = setTimeout(() => end(null), ANSWER); win.addEventListener('message', hear); win.parent.postMessage({owa: 'realtime-ticket', id}, '*')
  })
}

// on: {status(name, detail), message(m, now)}. Status is connecting, online, offline, or for good: none, full, elsewhere, refused.
export function createWire({world, session, on, open = url => new WebSocket(url), clock = createClock(), now = () => performance.now()}) {
  let socket = null, tries = 0, over = false, timer = 0; const sent = []
  const write = m => { if (socket?.readyState !== 1) return false; socket.send(JSON.stringify(m)); return true }
  async function connect() {
    on.status('connecting'); const pass = await session(); if (over) return
    if (!pass) { if (tries) return later(); over = true; return on.status('none') }
    const mine = socket = open(pass.server); let code = ''
    mine.onopen = () => write({t: 'hello', v: 1, ticket: pass.ticket, world, profile: {}})
    mine.onmessage = e => {
      if (socket !== mine || typeof e.data !== 'string') return; const m = read(e.data); if (!m) return
      if (m.t === 'error') { code = m.code; return }
      if (m.t === 'welcome') { tries = 0; clock.forget(); on.status('online', m.room) }
      if (m.t === 'snap') m.jump = clock.hear(m.time, now())
      on.message(m, now())
    }
    mine.onclose = e => {
      if (socket !== mine) return; socket = null; if (over) return
      if (FINAL.includes(e.code) || code === 'full' || code === 'version') { over = true; on.status(e.code === REPLACED ? 'elsewhere' : code === 'full' || e.code === 4503 ? 'full' : 'refused'); return }
      on.status('offline'); later()
    }
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(connect, AGAIN[Math.min(tries++, AGAIN.length - 1)]) }
  return {clock, connect, write, get online() { return socket?.readyState === 1 },
    state: s => write({t: 'state', s}),
    // The server drops what goes over its limit without a word, so it is kept under it here. What is held back is sent again anyway.
    event(e) { const t = now(); while (sent.length && sent[0] <= t - 1000) sent.shift(); if (sent.length >= EVENTS || !write({t: 'event', e})) return false; sent.push(t); return true },
    // Leaves the table for now. A page that comes back finds its way in again by itself.
    leave() { socket?.close() },
    close() { over = true; clearTimeout(timer); socket?.close(); socket = null }}
}
